import 'dotenv/config';
import { discordRetrySeconds, sendDiscordLimit } from './discordRateLimit.js';
import crypto from 'node:crypto';
import http from 'node:http';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { attachWebSocketServer, WsClient } from './features/multiplayer/wsServer.js';
import { MatchFormat } from './features/multiplayer/gameEngine.js';
import { MultiplayerStore, sanitizeUserIdentity, UserIdentity } from './features/multiplayer/matchStore.js';
import { OpponentHistoryStore } from './features/multiplayer/opponentRotation.js';
import { GamePersistence } from './features/multiplayer/persistence.js';

const required = ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_REDIRECT_URI', 'FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'] as const;
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing required environment variable ${name}`);
}

const discordClientId = process.env.DISCORD_CLIENT_ID!;
const discordClientSecret = process.env.DISCORD_CLIENT_SECRET!;
const redirectUri = process.env.DISCORD_REDIRECT_URI!;
const expectedDiscordClientId = '1578138680760078458';
const expectedDiscordRedirectUri = 'tictactoe07://oauth/discord';
if (discordClientId !== expectedDiscordClientId) {
  throw new Error('DISCORD_CLIENT_ID does not match the mobile app configuration');
}
if (redirectUri !== expectedDiscordRedirectUri) {
  throw new Error('DISCORD_REDIRECT_URI must exactly match the mobile app redirect URI');
}
const firebaseApp = getApps()[0] ?? initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID!,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
    privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
  }),
});

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: false }));
app.use(express.urlencoded({ extended: false, limit: '8kb' }));
app.use(express.json({ limit: '16kb' }));

const oauthLimiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });
const roomJoinLimiter = rateLimit({ windowMs: 60_000, limit: 25, standardHeaders: true, legacyHeaders: false, message: { error: 'rate_limited', message: 'Too many room join attempts. Wait a minute and try again.' } });
const apiLimiter = rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false });

app.get('/health', (_req, res) => res.json({ ok: true }));

let discordRetryAt = 0;

async function handleDiscordLimit(response: globalThis.Response, res: Response, stage: string) {
  const seconds = await discordRetrySeconds(response);
  if (seconds) discordRetryAt = Math.max(discordRetryAt, Date.now() + seconds * 1000);
  const scope = response.headers.get('x-ratelimit-scope') ?? 'unknown';
  console.warn(`[discord-auth] ${stage} status=429 scope=${scope} retry_seconds=${seconds ?? 'unknown'}`);
  return sendDiscordLimit(res, seconds);
}

// Used as the OAuth token endpoint by AppAuth. The mobile OAuth library checks
// state before sending the code here and supplies its PKCE verifier. Discord
// then independently verifies that verifier against the original challenge.
app.post('/auth/discord/token', oauthLimiter, async (req: Request, res: Response) => {
  let stage = 'request_received';
  console.info('[discord-auth] request received');
  const { code, code_verifier: codeVerifier, grant_type: grantType } = req.body as Record<string, string | undefined>;
  if (grantType !== 'authorization_code' || !code || !codeVerifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)) {
    console.warn('[discord-auth] validation failed; status=400');
    return res.status(400).json({ error: 'invalid_request', error_description: 'Authorization code and PKCE verifier are required.' });
  }

  const remaining = Math.ceil((discordRetryAt - Date.now()) / 1000);
  if (remaining > 0) return sendDiscordLimit(res, remaining);
  try {
    stage = 'discord_token_exchange';
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: discordClientId,
        client_secret: discordClientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }).toString(),
      signal: globalThis.AbortSignal.timeout(10_000),
    });
    if (tokenResponse.status === 429) return await handleDiscordLimit(tokenResponse, res, stage);
    if (!tokenResponse.ok) {
      // Do not relay Discord's response body, which may contain sensitive details.
      console.warn(`[discord-auth] token exchange rejected; status=${tokenResponse.status}; response_status=401`);
      return res.status(401).json({ error: 'invalid_grant', error_description: 'Discord rejected the authorization code.' });
    }
    console.info(`[discord-auth] token exchange succeeded; status=${tokenResponse.status}`);
    const tokenData = await tokenResponse.json() as { access_token?: string; token_type?: string };
    if (!tokenData.access_token) {
      console.error('[discord-auth] token response missing access token; response_status=502');
      return res.status(502).json({ error: 'server_error' });
    }

    stage = 'discord_identity';
    const identityResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `${tokenData.token_type ?? 'Bearer'} ${tokenData.access_token}` },
      signal: globalThis.AbortSignal.timeout(10_000),
    });
    if (identityResponse.status === 429) return await handleDiscordLimit(identityResponse, res, stage);
    if (!identityResponse.ok) {
      console.warn(`[discord-auth] identity lookup failed; status=${identityResponse.status}; response_status=401`);
      return res.status(401).json({ error: 'invalid_grant', error_description: 'Discord identity verification failed.' });
    }
    const identity = await identityResponse.json() as { id?: string; username?: string; global_name?: string | null; avatar?: string | null };
    if (!identity.id || !/^\d{15,22}$/.test(identity.id) || !identity.username) {
      console.warn('[discord-auth] identity validation failed; response_status=401');
      return res.status(401).json({ error: 'invalid_grant', error_description: 'Discord returned an invalid identity.' });
    }
    console.info('[discord-auth] Discord identity verified');

    // Use Discord's immutable user ID as the Firebase UID, so later logins
    // retrieve the same account. Only verified Discord data enters claims.
    stage = 'firebase_user';
    const uid = `discord_${identity.id}`;
    try {
      await getAuth(firebaseApp).getUser(uid);
      console.info('[discord-auth] Firebase user retrieved');
    } catch (error) {
      if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
      try {
        await getAuth(firebaseApp).createUser({ uid, displayName: identity.global_name || identity.username });
        console.info('[discord-auth] Firebase user created');
      } catch (createError) {
        if ((createError as { code?: string }).code !== 'auth/uid-already-exists') throw createError;
        console.info('[discord-auth] Firebase user already exists');
      }
    }
    stage = 'firebase_custom_token';
    const customToken = await getAuth(firebaseApp).createCustomToken(uid, {
      discordId: identity.id,
      discordUsername: identity.username,
      discordGlobalName: identity.global_name || '',
      discordAvatar: identity.avatar ?? '',
    });
    res.setHeader('Cache-Control', 'no-store');
    console.info('[discord-auth] Firebase custom token generated; response_status=200');
    return res.json({ access_token: customToken, token_type: 'Bearer', expires_in: 3600 });
  } catch (error) {
    const errorCode = (error as { code?: string } | null)?.code;
    console.error(`[discord-auth] ${stage} failed; code=${typeof errorCode === 'string' ? errorCode : 'unknown'}; response_status=502`);
    return res.status(502).json({ error: 'server_error', error_description: 'Discord sign-in could not be completed. Try again.' });
  }
});

// Guest custom token endpoint so Guest sessions have a verified Firebase UID
// even when client-side Anonymous Sign-In is disabled in Firebase Console.
app.post('/auth/guest/token', oauthLimiter, async (req: Request, res: Response) => {
  const { displayName } = req.body as { displayName?: unknown };
  const cleanName = typeof displayName === 'string' ? displayName.trim().slice(0, 18) : '';
  if (!cleanName) {
    return res.status(400).json({ error: 'invalid_request', message: 'Display name is required.' });
  }
  try {
    const guestId = `guest_${crypto.randomBytes(10).toString('hex')}`;
    await getAuth(firebaseApp).createUser({ uid: guestId, displayName: cleanName });
    const customToken = await getAuth(firebaseApp).createCustomToken(guestId, { isGuest: true });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ uid: guestId, customToken });
  } catch {
    return res.status(502).json({ error: 'server_error', message: 'Could not initialize guest session.' });
  }
});

// ─── Firebase Auth Middleware for Multiplayer API ─────────────────────
interface AuthedRequest extends Request {
  uid?: string;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'unauthorized', message: 'Sign in required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'unauthorized', message: 'Sign in required.' });
    return;
  }
  try {
    const decoded = await getAuth(firebaseApp).verifyIdToken(token);
    req.uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized', message: 'Session expired. Please sign in again.' });
  }
}

function parseFormat(raw: unknown): MatchFormat | null {
  return raw === 'single' || raw === 'bestOf3' || raw === 'bestOf5' ? raw : null;
}

const MATCH_RETENTION_MS = 30 * 60 * 1000;
const persistence = new GamePersistence();
const opponentHistory = new OpponentHistoryStore(undefined, persistence);
const store = new MultiplayerStore(opponentHistory, persistence);

function rememberProfile(identity: UserIdentity): void {
  void persistence.touchProfile(identity.uid, {
    name: identity.name,
    avatarId: identity.avatarId,
    photoUrl: identity.photoUrl ?? null,
  });
}

app.use('/api', apiLimiter, requireAuth);

app.get('/api/matches/active', (req: AuthedRequest, res: Response) => {
  return res.json(store.getActiveStateForUser(req.uid!));
});

app.post('/api/matchmaking/join', (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const format = parseFormat(body.format) ?? 'bestOf3';
  const identity = sanitizeUserIdentity(req.uid!, body);
  rememberProfile(identity);
  const result = store.joinQueue(identity, format);
  return res.json(result);
});

app.post('/api/matchmaking/leave', (req: AuthedRequest, res: Response) => {
  const left = store.leaveQueue(req.uid!);
  return res.json({ ok: true, left });
});

app.get('/api/matchmaking/status', (req: AuthedRequest, res: Response) => {
  return res.json(store.getQueueStatus(req.uid!));
});

app.post('/api/rooms', (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const format = parseFormat(body.format);
  if (!format) {
    return res.status(400).json({ error: 'invalid_format', message: 'Choose Best of 1, Best of 3, or Best of 5.' });
  }
  const identity = sanitizeUserIdentity(req.uid!, body);
  rememberProfile(identity);
  const room = store.createPrivateRoom(identity, format);
  return res.status(201).json({ room });
});

app.get('/api/rooms/:code', (req: AuthedRequest, res: Response) => {
  const code = String(req.params.code ?? '');
  if (!/^\d{4}$/.test(code)) {
    return res.status(400).json({ error: 'invalid_code', message: 'Enter a valid 4-digit room code.' });
  }
  const room = store.getRoom(code);
  if (!room) {
    return res.status(404).json({ error: 'not_found', message: 'Room not found or expired.' });
  }
  return res.json({ room });
});

app.post('/api/rooms/:code/join', roomJoinLimiter, (req: AuthedRequest, res: Response) => {
  const code = String(req.params.code ?? '');
  const body = (req.body ?? {}) as Record<string, unknown>;
  const identity = sanitizeUserIdentity(req.uid!, body);
  rememberProfile(identity);
  const result = store.joinPrivateRoom(code, identity);
  if (!result.ok) {
    return res.status(result.status).json({ error: 'join_failed', message: result.message });
  }
  return res.json({ room: result.room, match: result.match });
});

app.delete('/api/rooms/:code', (req: AuthedRequest, res: Response) => {
  const code = String(req.params.code ?? '');
  const result = store.cancelRoom(code, req.uid!);
  if (!result.ok) {
    return res.status(result.status).json({ error: 'cancel_failed', message: result.message });
  }
  return res.json({ ok: true });
});

app.get('/api/matches/:matchId', (req: AuthedRequest, res: Response) => {
  const match = store.getMatch(String(req.params.matchId ?? ''), req.uid!);
  if (!match) {
    return res.status(404).json({ error: 'not_found', message: 'Match not found.' });
  }
  return res.json({ match });
});

app.post('/api/matches/:matchId/move', (req: AuthedRequest, res: Response) => {
  const index = Number((req.body as { index?: unknown })?.index);
  const result = store.makeMove(String(req.params.matchId ?? ''), req.uid!, index);
  if (!result.ok) {
    return res.status(result.status).json({ error: 'move_rejected', message: result.message });
  }
  return res.json({ match: result.match });
});

app.post('/api/matches/:matchId/next-round', (req: AuthedRequest, res: Response) => {
  const result = store.advanceNextRound(String(req.params.matchId ?? ''), req.uid!);
  if (!result.ok) {
    return res.status(result.status).json({ error: 'next_round_rejected', message: result.message });
  }
  return res.json({ match: result.match });
});

app.post('/api/matches/:matchId/rematch', (req: AuthedRequest, res: Response) => {
  const result = store.requestRematch(String(req.params.matchId ?? ''), req.uid!);
  if (!result.ok) {
    return res.status(result.status).json({ error: 'rematch_rejected', message: result.message });
  }
  return res.json({ match: result.match, newMatch: result.newMatch ?? null });
});

app.post('/api/matches/:matchId/comment', (req: AuthedRequest, res: Response) => {
  const commentId = String((req.body as { commentId?: unknown })?.commentId ?? '');
  const result = store.sendComment(String(req.params.matchId ?? ''), req.uid!, commentId);
  if (!result.ok) {
    return res.status(result.status).json({ error: 'comment_rejected', message: result.message });
  }
  return res.json({ comment: result.event });
});

app.post('/api/matches/:matchId/leave', (req: AuthedRequest, res: Response) => {
  store.leaveMatch(String(req.params.matchId ?? ''), req.uid!);
  return res.json({ ok: true });
});

app.use((_req, res) => res.status(404).json({ error: 'not_found' }));

const server = http.createServer(app);

attachWebSocketServer(server, {
  path: '/ws',
  onMessage: (client: WsClient, raw: string) => {
    void handleWsMessage(client, raw);
  },
  onClose: (client: WsClient) => {
    store.unregisterSocket(client);
  },
});

async function handleWsMessage(client: WsClient, raw: string): Promise<void> {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    client.send({ type: 'error', message: 'Malformed message.' });
    return;
  }

  const type = msg.type;
  if (type === 'ping') {
    client.send({ type: 'pong', ts: Date.now() });
    return;
  }

  if (type === 'auth') {
    const token = typeof msg.token === 'string' ? msg.token : '';
    if (!token) {
      client.send({ type: 'auth_error', message: 'Token required.' });
      return;
    }
    try {
      const decoded = await getAuth(firebaseApp).verifyIdToken(token);
      if (client.uid && client.uid !== decoded.uid) {
        store.unregisterSocket(client);
      }
      client.uid = decoded.uid;
      store.registerSocket(client);
      client.send({ type: 'auth_ok', uid: decoded.uid });
    } catch {
      client.send({ type: 'auth_error', message: 'Invalid or expired auth token.' });
    }
    return;
  }

  if (!client.uid) {
    client.send({ type: 'error', message: 'Authenticate before sending game actions.' });
    return;
  }

  if (type === 'make_move') {
    const matchId = String(msg.matchId ?? '');
    const index = Number(msg.index);
    const result = store.makeMove(matchId, client.uid, index);
    if (!result.ok) {
      client.send({ type: 'action_error', action: 'make_move', message: result.message });
    }
    return;
  }

  if (type === 'next_round') {
    const matchId = String(msg.matchId ?? '');
    const result = store.advanceNextRound(matchId, client.uid);
    if (!result.ok) {
      client.send({ type: 'action_error', action: 'next_round', message: result.message });
    }
    return;
  }

  if (type === 'request_rematch') {
    const matchId = String(msg.matchId ?? '');
    const result = store.requestRematch(matchId, client.uid);
    if (!result.ok) {
      client.send({ type: 'action_error', action: 'request_rematch', message: result.message });
    }
    return;
  }

  if (type === 'send_comment') {
    const matchId = String(msg.matchId ?? '');
    const commentId = String(msg.commentId ?? '');
    const result = store.sendComment(matchId, client.uid, commentId);
    if (!result.ok) {
      client.send({ type: 'action_error', action: 'send_comment', message: result.message });
    }
    return;
  }

  if (type === 'leave_match') {
    const matchId = String(msg.matchId ?? '');
    store.leaveMatch(matchId, client.uid);
    return;
  }
}

const port = Number(process.env.PORT ?? 8787);
server.listen(port, '0.0.0.0', () => console.log(`Auth & Multiplayer API listening on port ${port}`));

// Restore durable state once the database is reachable, then keep history tidy.
void persistence.ready.then(async (ready) => {
  if (!ready) { return; }
  await opponentHistory.hydrateFromDatabase();
  await store.hydrateRecentOpponents();
  await store.restoreFromDatabase(MATCH_RETENTION_MS);
  await persistence.pruneExpiredMatches(MATCH_RETENTION_MS);
});

const pruneTimer = setInterval(() => {
  void persistence.pruneExpiredMatches(MATCH_RETENTION_MS);
}, 10 * 60 * 1000);
pruneTimer.unref?.();

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}; shutting down.`);
  clearInterval(pruneTimer);
  store.dispose();
  await persistence.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 8000).unref?.();
}

process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('SIGINT', () => { void shutdown('SIGINT'); });
