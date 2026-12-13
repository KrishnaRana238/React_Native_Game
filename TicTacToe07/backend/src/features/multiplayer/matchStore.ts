import crypto from 'node:crypto';
import {
  AvatarId,
  BoardCell,
  choosePersonaMove,
  createSeries,
  emptyBoard,
  GamePlayer,
  getPersonaById,
  inspectBoard,
  MatchFormat,
  MatchResult,
  placeMark,
  PlayerMark,
  QUICK_COMMENTS,
  recordRound,
  SeriesState,
  startNextRound,
} from './gameEngine.js';
import { OpponentHistoryStore } from './opponentRotation.js';
import type { GamePersistence, MatchSnapshotLike } from './persistence.js';
import type { WsClient } from './wsServer.js';

export interface UserIdentity {
  uid: string;
  name: string;
  avatarId: AvatarId;
  photoUrl?: string;
}

export interface QuickCommentEvent {
  eventId: string;
  commentId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}

export interface MatchSnapshot {
  matchId: string;
  source: 'online' | 'friend';
  roomCode: string | null;
  format: MatchFormat;
  board: BoardCell[];
  turn: PlayerMark;
  series: SeriesState;
  roundSummary: {
    result: ReturnType<typeof inspectBoard>;
    playersForRound: { x: GamePlayer; o: GamePlayer };
    completed: boolean;
  } | null;
  isBotMatch: boolean;
  readyForNextRound: string[];
  rematchRequestedBy: string[];
  rematchMatchId: string | null;
  lastComment: QuickCommentEvent | null;
  updatedAt: number;
}

export interface RoomSnapshot {
  code: string;
  inviteLink: string;
  format: MatchFormat;
  status: 'waiting' | 'matched' | 'cancelled' | 'expired';
  host: GamePlayer;
  guest: GamePlayer | null;
  matchId: string | null;
  expiresAt: number;
}

interface InternalMatch extends MatchSnapshot {
  botTimer: ReturnType<typeof setTimeout> | null;
  personaId: string | null;
  commentCooldowns: Map<string, number>;
  createdAt: number;
}

interface InternalRoom extends RoomSnapshot {
  timer: ReturnType<typeof setTimeout> | null;
}

interface QueueEntry {
  uid: string;
  player: UserIdentity;
  format: MatchFormat;
  joinedAt: number;
  matched: boolean;
  timer: ReturnType<typeof setTimeout>;
}

const VALID_AVATARS = new Set<AvatarId>(['comet', 'fox', 'owl', 'cat', 'robot', 'star']);
const BOT_FALLBACK_MS = 20_000;
// How many recent human opponents are excluded when a fresh opponent exists.
const RECENT_OPPONENT_WINDOW = Math.max(1, Number(process.env.RECENT_OPPONENT_WINDOW ?? 5));
const ROOM_TTL_MS = 15 * 60 * 1000;
const MATCH_TTL_MS = 30 * 60 * 1000;
const COMMENT_COOLDOWN_MS = 2_000;

function sanitizeAvatar(raw: unknown): AvatarId {
  return typeof raw === 'string' && VALID_AVATARS.has(raw as AvatarId) ? (raw as AvatarId) : 'comet';
}

function sanitizeName(raw: unknown, fallback = 'Player'): string {
  if (typeof raw !== 'string') { return fallback; }
  const clean = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  return clean || fallback;
}

export function sanitizeUserIdentity(uid: string, body: Record<string, unknown>): UserIdentity {
  return {
    uid,
    name: sanitizeName(body.name, 'Player'),
    avatarId: sanitizeAvatar(body.avatarId),
    photoUrl: typeof body.photoUrl === 'string' && (body.photoUrl.startsWith('https://') ||
      (body.photoUrl.length <= 6500 && /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(body.photoUrl))) ? body.photoUrl : undefined,
  };
}

export class MultiplayerStore {
  private socketsByUid = new Map<string, Set<WsClient>>();
  private matches = new Map<string, InternalMatch>();
  private activeMatchByUid = new Map<string, string>();
  private rooms = new Map<string, InternalRoom>();
  private roomByHostUid = new Map<string, string>();
  private queue: QueueEntry[] = [];
  private recentOpponents = new Map<string, string[]>();
  private cleanupTimer: ReturnType<typeof setInterval>;
  private readonly opponentHistory: OpponentHistoryStore;
  private readonly persistence: GamePersistence | null;

  constructor(opponentHistory = new OpponentHistoryStore(), persistence: GamePersistence | null = null) {
    this.opponentHistory = opponentHistory;
    this.persistence = persistence;
    this.cleanupTimer = setInterval(() => this.pruneExpired(), 60_000);
    this.cleanupTimer.unref?.();
  }

  /**
   * Reload matches recorded in the database so in-progress games survive a
   * server restart or redeployment and clients can resume them.
   */
  async restoreFromDatabase(maxAgeMs = MATCH_TTL_MS): Promise<number> {
    if (!this.persistence) { return 0; }
    const persisted = await this.persistence.loadRecentMatches(maxAgeMs);
    let restored = 0;
    for (const entry of persisted) {
      const snap = entry.snapshot;
      if (!snap?.matchId || this.matches.has(snap.matchId)) { continue; }
      if (snap.series?.status === 'won' || snap.series?.status === 'draw') { continue; }
      const full = snap as unknown as MatchSnapshot;
      const match: InternalMatch = {
        ...full,
        personaId: entry.personaId,
        botTimer: null,
        commentCooldowns: new Map(),
        createdAt: snap.updatedAt ?? Date.now(),
      };
      this.matches.set(match.matchId, match);
      this.activeMatchByUid.set(match.series.playerA.id, match.matchId);
      if (!match.isBotMatch) {
        this.activeMatchByUid.set(match.series.playerB.id, match.matchId);
      }
      this.scheduleBotTurnIfNeeded(match);
      restored += 1;
    }
    if (restored > 0) {
      console.info(`[persistence] restored ${restored} active match(es) from database`);
    }
    return restored;
  }

  /**
   * Load the persisted recent-human-opponent windows so matchmaking keeps
   * avoiding reruns of the same pairing across server restarts.
   */
  async hydrateRecentOpponents(): Promise<void> {
    if (!this.persistence) { return; }
    const stored = await this.persistence.loadAllHumanOpponents();
    let loaded = 0;
    for (const [uid, ids] of Object.entries(stored)) {
      if (!Array.isArray(ids) || ids.length === 0) { continue; }
      this.recentOpponents.set(uid, ids.slice(-RECENT_OPPONENT_WINDOW));
      loaded += 1;
    }
    if (loaded > 0) {
      console.info(`[matchmaking] loaded recent-opponent history for ${loaded} player(s)`);
    }
  }

  private isRecentOpponent(uid: string, opponentUid: string): boolean {
    const recent = this.recentOpponents.get(uid);
    return Boolean(recent && recent.includes(opponentUid));
  }

  /** Track a human pairing so the same two players are not matched back-to-back. */
  private recordEncounter(uidA: string, uidB: string): void {
    for (const [self, other] of [[uidA, uidB], [uidB, uidA]] as const) {
      const updated = [...(this.recentOpponents.get(self) ?? []).filter(id => id !== other), other]
        .slice(-RECENT_OPPONENT_WINDOW);
      this.recentOpponents.set(self, updated);
      void this.persistence?.saveHumanOpponents(self, updated);
    }
  }

  /**
   * Drop a player's pending matchmaking entry. Called whenever a player enters a
   * live match so a queued player can never be pulled into two games at once.
   */
  private clearQueueEntry(uid: string): boolean {
    const index = this.queue.findIndex(entry => entry.uid === uid && !entry.matched);
    if (index === -1) { return false; }
    const [entry] = this.queue.splice(index, 1);
    entry.matched = true;
    clearTimeout(entry.timer);
    return true;
  }

  private persistMatch(match: InternalMatch): void {
    if (!this.persistence) { return; }
    void this.persistence.saveMatch(this.toMatchSnapshot(match) as unknown as MatchSnapshotLike, match.personaId);
  }

  dispose(): void {
    clearInterval(this.cleanupTimer);
    for (const entry of this.queue) {
      clearTimeout(entry.timer);
    }
    this.queue = [];
    for (const match of this.matches.values()) {
      if (match.botTimer) { clearTimeout(match.botTimer); }
    }
    for (const room of this.rooms.values()) {
      if (room.timer) { clearTimeout(room.timer); }
    }
  }

  registerSocket(client: WsClient): void {
    if (!client.uid) { return; }
    let set = this.socketsByUid.get(client.uid);
    if (!set) {
      set = new Set();
      this.socketsByUid.set(client.uid, set);
    }
    set.add(client);
    this.setPlayerConnectivity(client.uid, true);

    const activeMatchId = this.activeMatchByUid.get(client.uid);
    if (activeMatchId) {
      const match = this.matches.get(activeMatchId);
      if (match) {
        client.send({ type: 'match_state', match: this.toMatchSnapshot(match) });
      }
    }
    const hostCode = this.roomByHostUid.get(client.uid);
    if (hostCode) {
      const room = this.rooms.get(hostCode);
      if (room && room.status === 'waiting') {
        client.send({ type: 'room_updated', room: this.toRoomSnapshot(room) });
      }
    }
  }

  unregisterSocket(client: WsClient): void {
    if (!client.uid) { return; }
    const set = this.socketsByUid.get(client.uid);
    if (!set) { return; }
    set.delete(client);
    if (set.size === 0) {
      this.socketsByUid.delete(client.uid);
      this.setPlayerConnectivity(client.uid, false);
    }
  }

  private emitToUser(uid: string, payload: unknown): void {
    const set = this.socketsByUid.get(uid);
    if (!set) { return; }
    for (const client of set) {
      client.send(payload);
    }
  }

  private emitMatchState(match: InternalMatch): void {
    const snapshot = this.toMatchSnapshot(match);
    this.emitToUser(match.series.playerA.id, { type: 'match_state', match: snapshot });
    if (!match.isBotMatch) {
      this.emitToUser(match.series.playerB.id, { type: 'match_state', match: snapshot });
    }
  }

  private setPlayerConnectivity(uid: string, connected: boolean): void {
    const matchId = this.activeMatchByUid.get(uid);
    if (!matchId) { return; }
    const match = this.matches.get(matchId);
    if (!match) { return; }
    if (match.series.playerA.id === uid) { match.series.playerA.connected = connected; }
    if (match.series.playerB.id === uid) { match.series.playerB.connected = connected; }
    if (match.series.playerX.id === uid) { match.series.playerX.connected = connected; }
    if (match.series.playerO.id === uid) { match.series.playerO.connected = connected; }
    match.updatedAt = Date.now();
    this.emitMatchState(match);
  }

  private toMatchSnapshot(m: InternalMatch): MatchSnapshot {
    return {
      matchId: m.matchId,
      source: m.source,
      roomCode: m.roomCode,
      format: m.format,
      board: [...m.board],
      turn: m.turn,
      series: m.series,
      roundSummary: m.roundSummary,
      isBotMatch: m.isBotMatch,
      readyForNextRound: [...m.readyForNextRound],
      rematchRequestedBy: [...m.rematchRequestedBy],
      rematchMatchId: m.rematchMatchId,
      lastComment: m.lastComment,
      updatedAt: m.updatedAt,
    };
  }

  private toRoomSnapshot(r: InternalRoom): RoomSnapshot {
    return {
      code: r.code,
      inviteLink: r.inviteLink,
      format: r.format,
      status: r.status,
      host: r.host,
      guest: r.guest,
      matchId: r.matchId,
      expiresAt: r.expiresAt,
    };
  }

  private createMatch(params: {
    source: 'online' | 'friend';
    roomCode: string | null;
    format: MatchFormat;
    playerA: GamePlayer;
    playerB: GamePlayer;
    isBotMatch: boolean;
    personaId?: string | null;
  }): InternalMatch {
    const matchId = `m_${crypto.randomBytes(8).toString('hex')}`;
    const series = createSeries(params.playerA, params.playerB, params.format);
    const now = Date.now();

    const match: InternalMatch = {
      matchId,
      source: params.source,
      roomCode: params.roomCode,
      format: params.format,
      board: emptyBoard(),
      turn: 'X',
      series,
      roundSummary: null,
      isBotMatch: params.isBotMatch,
      personaId: params.personaId ?? null,
      readyForNextRound: [],
      rematchRequestedBy: [],
      rematchMatchId: null,
      lastComment: null,
      updatedAt: now,
      createdAt: now,
      botTimer: null,
      commentCooldowns: new Map(),
    };

    this.matches.set(matchId, match);
    // A player who already entered a live match must never be matched into a
    // second one, so both participants are pulled out of the queue the moment
    // the match is created (including matches started from a friend-room invite).
    this.clearQueueEntry(params.playerA.id);
    this.clearQueueEntry(params.playerB.id);
    this.activeMatchByUid.set(params.playerA.id, matchId);
    if (!params.isBotMatch) {
      this.activeMatchByUid.set(params.playerB.id, matchId);
      // Remember this human pairing so a later rematch or queue re-entry can
      // prioritise a different opponent.
      this.recordEncounter(params.playerA.id, params.playerB.id);
    }

    this.scheduleBotTurnIfNeeded(match);
    this.persistMatch(match);
    return match;
  }

  getActiveStateForUser(uid: string): { match: MatchSnapshot | null; room: RoomSnapshot | null; inQueue: boolean } {
    const matchId = this.activeMatchByUid.get(uid);
    const match = matchId ? this.matches.get(matchId) : undefined;
    const roomCode = this.roomByHostUid.get(uid);
    const room = roomCode ? this.rooms.get(roomCode) : undefined;
    const inQueue = this.queue.some(q => q.uid === uid && !q.matched);
    return {
      match: match ? this.toMatchSnapshot(match) : null,
      room: room && room.status === 'waiting' ? this.toRoomSnapshot(room) : null,
      inQueue,
    };
  }

  // ─── Matchmaking ──────────────────────────────────────────────────

  joinQueue(user: UserIdentity, format: MatchFormat): { status: 'queued' | 'matched'; match?: MatchSnapshot } {
    const existingMatchId = this.activeMatchByUid.get(user.uid);
    if (existingMatchId) {
      const existing = this.matches.get(existingMatchId);
      if (existing && !existing.series.completed) {
        return { status: 'matched', match: this.toMatchSnapshot(existing) };
      }
      this.activeMatchByUid.delete(user.uid);
    }

    const alreadyInQueue = this.queue.find(entry => entry.uid === user.uid && !entry.matched);
    if (alreadyInQueue?.format === format) return { status: 'queued' };
    if (alreadyInQueue) this.clearQueueEntry(user.uid);

    // A busy event loop may deliver a late join before a due timer callback.
    const now = Date.now();
    for (const entry of this.queue.filter(q => now - q.joinedAt >= BOT_FALLBACK_MS)) {
      clearTimeout(entry.timer);
      this.triggerBotFallback(entry);
    }

    // Prefer the longest-waiting opponent who is not in either player's recent
    // window. If every waiting player is a recent opponent, fall back to the
    // longest-waiting one so the player is never kept waiting indefinitely.
    const eligible = this.queue.filter(entry => !entry.matched && entry.uid !== user.uid && entry.format === format);
    const preferred = eligible.find(entry =>
      !this.isRecentOpponent(user.uid, entry.uid) && !this.isRecentOpponent(entry.uid, user.uid),
    ) ?? eligible[0];

    if (preferred) {
      const opponentIndex = this.queue.indexOf(preferred);
      const opponent = this.queue.splice(opponentIndex, 1)[0];
      opponent.matched = true;
      clearTimeout(opponent.timer);

      const playerA: GamePlayer = {
        id: opponent.player.uid,
        name: opponent.player.name,
        avatarId: opponent.player.avatarId,
        photoUrl: opponent.player.photoUrl,
        mark: 'X',
        connected: this.socketsByUid.has(opponent.player.uid),
      };
      const playerB: GamePlayer = {
        id: user.uid,
        name: user.name,
        avatarId: user.avatarId,
        photoUrl: user.photoUrl,
        mark: 'O',
        connected: this.socketsByUid.has(user.uid),
      };

      const match = this.createMatch({
        source: 'online',
        roomCode: null,
        format,
        playerA,
        playerB,
        isBotMatch: false,
      });

      const snapshot = this.toMatchSnapshot(match);
      this.emitToUser(playerA.id, { type: 'matchmaking_matched', match: snapshot });
      this.emitToUser(playerB.id, { type: 'matchmaking_matched', match: snapshot });
      return { status: 'matched', match: snapshot };
    }

    const entry: QueueEntry = {
      uid: user.uid,
      player: user,
      format,
      joinedAt: Date.now(),
      matched: false,
      timer: setTimeout(() => {
        this.triggerBotFallback(entry);
      }, BOT_FALLBACK_MS),
    };
    entry.timer.unref?.();
    this.queue.push(entry);

    return { status: 'queued' };
  }

  private triggerBotFallback(entry: QueueEntry): void {
    if (entry.matched) { return; }
    entry.matched = true;

    const idx = this.queue.indexOf(entry);
    if (idx !== -1) {
      this.queue.splice(idx, 1);
    }

    const persona = this.opponentHistory.select(entry.uid);

    const playerA: GamePlayer = {
      id: entry.player.uid,
      name: entry.player.name,
      avatarId: entry.player.avatarId,
      photoUrl: entry.player.photoUrl,
      mark: 'X',
      connected: this.socketsByUid.has(entry.player.uid),
    };
    const personaPlayer: GamePlayer = {
      id: persona.id,
      name: persona.username,
      avatarId: persona.avatarId,
      avatarEmoji: persona.avatarEmoji,
      avatarColor: persona.avatarColor,
      handle: persona.handle,
      level: persona.level,
      rank: persona.rank,
      difficulty: persona.difficulty,
      mark: 'O',
      isBot: true,
      connected: true,
    };

    const match = this.createMatch({
      source: 'online',
      roomCode: null,
      format: entry.format,
      playerA,
      playerB: personaPlayer,
      isBotMatch: true,
      personaId: persona.id,
    });

    const snapshot = this.toMatchSnapshot(match);
    this.emitToUser(playerA.id, { type: 'matchmaking_matched', match: snapshot });
  }

  leaveQueue(uid: string): boolean {
    return this.clearQueueEntry(uid);
  }

  getQueueStatus(uid: string): { status: 'idle' | 'queued' | 'matched'; match?: MatchSnapshot } {
    const matchId = this.activeMatchByUid.get(uid);
    if (matchId) {
      const match = this.matches.get(matchId);
      if (match) {
        return { status: 'matched', match: this.toMatchSnapshot(match) };
      }
    }
    const entry = this.queue.find(q => q.uid === uid && !q.matched);
    if (entry) {
      return { status: 'queued' };
    }
    return { status: 'idle' };
  }

  // ─── Private Rooms ────────────────────────────────────────────────

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 500; attempt++) {
      const code = crypto.randomInt(0, 10_000).toString().padStart(4, '0');
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('No available room codes');
  }

  createPrivateRoom(user: UserIdentity, format: MatchFormat): RoomSnapshot {
    const previousCode = this.roomByHostUid.get(user.uid);
    if (previousCode) {
      this.cancelRoom(previousCode, user.uid);
    }

    const code = this.generateUniqueRoomCode();
    const host: GamePlayer = {
      id: user.uid,
      name: user.name,
      avatarId: user.avatarId,
      photoUrl: user.photoUrl,
      mark: 'X',
      connected: this.socketsByUid.has(user.uid),
    };

    const room: InternalRoom = {
      code,
      inviteLink: `tictactoe07://join/${code}`,
      format,
      status: 'waiting',
      host,
      guest: null,
      matchId: null,
      expiresAt: Date.now() + ROOM_TTL_MS,
      timer: setTimeout(() => {
        const current = this.rooms.get(code);
        if (current && current.status === 'waiting') {
          current.status = 'expired';
          this.roomByHostUid.delete(current.host.id);
          this.emitToUser(current.host.id, { type: 'room_updated', room: this.toRoomSnapshot(current) });
          this.rooms.delete(code);
        }
      }, ROOM_TTL_MS),
    };
    room.timer?.unref?.();

    this.rooms.set(code, room);
    this.roomByHostUid.set(user.uid, code);
    return this.toRoomSnapshot(room);
  }

  getRoom(code: string): RoomSnapshot | null {
    const room = this.rooms.get(code);
    if (!room) { return null; }
    if (room.status === 'waiting' && Date.now() > room.expiresAt) {
      room.status = 'expired';
      this.roomByHostUid.delete(room.host.id);
      this.rooms.delete(code);
      return null;
    }
    return this.toRoomSnapshot(room);
  }

  joinPrivateRoom(code: string, user: UserIdentity): { ok: true; room: RoomSnapshot; match: MatchSnapshot } | { ok: false; status: number; message: string } {
    if (!/^\d{4}$/.test(code)) {
      return { ok: false, status: 400, message: 'Enter a valid 4-digit numeric room code.' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, status: 404, message: 'Room not found. Check the 4-digit code or ask your friend for a new invite.' };
    }
    if (room.status === 'cancelled') {
      return { ok: false, status: 410, message: 'This room was cancelled by the host.' };
    }
    if (room.status === 'expired' || (room.status === 'waiting' && Date.now() > room.expiresAt)) {
      room.status = 'expired';
      this.roomByHostUid.delete(room.host.id);
      this.rooms.delete(code);
      return { ok: false, status: 410, message: 'This room has expired.' };
    }
    if (room.host.id === user.uid) {
      if (room.matchId) {
        const existingMatch = this.matches.get(room.matchId);
        if (existingMatch) {
          return { ok: true, room: this.toRoomSnapshot(room), match: this.toMatchSnapshot(existingMatch) };
        }
      }
      return { ok: false, status: 400, message: 'You are the host of this room. Share the code with a friend!' };
    }
    if (room.guest && room.guest.id === user.uid && room.matchId) {
      const existingMatch = this.matches.get(room.matchId);
      if (existingMatch) {
        return { ok: true, room: this.toRoomSnapshot(room), match: this.toMatchSnapshot(existingMatch) };
      }
    }
    if (room.status !== 'waiting' || room.guest !== null) {
      return { ok: false, status: 409, message: 'This room is already full.' };
    }

    const guest: GamePlayer = {
      id: user.uid,
      name: user.name,
      avatarId: user.avatarId,
      photoUrl: user.photoUrl,
      mark: 'O',
      connected: this.socketsByUid.has(user.uid),
    };
    room.guest = guest;
    room.status = 'matched';
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    this.roomByHostUid.delete(room.host.id);

    const match = this.createMatch({
      source: 'friend',
      roomCode: room.code,
      format: room.format,
      playerA: { ...room.host, connected: this.socketsByUid.has(room.host.id) },
      playerB: guest,
      isBotMatch: false,
    });
    room.matchId = match.matchId;

    const roomSnap = this.toRoomSnapshot(room);
    const matchSnap = this.toMatchSnapshot(match);

    this.emitToUser(room.host.id, { type: 'room_matched', room: roomSnap, match: matchSnap });
    this.emitToUser(guest.id, { type: 'room_matched', room: roomSnap, match: matchSnap });

    return { ok: true, room: roomSnap, match: matchSnap };
  }

  cancelRoom(code: string, uid: string): { ok: true } | { ok: false; status: number; message: string } {
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, status: 404, message: 'Room not found.' };
    }
    if (room.host.id !== uid) {
      return { ok: false, status: 403, message: 'Only the host can cancel this room.' };
    }
    if (room.status !== 'waiting') {
      return { ok: false, status: 409, message: 'Match has already started.' };
    }
    room.status = 'cancelled';
    if (room.timer) { clearTimeout(room.timer); room.timer = null; }
    this.roomByHostUid.delete(uid);
    this.rooms.delete(code);
    return { ok: true };
  }

  // ─── Active Match Actions ─────────────────────────────────────────

  getMatch(matchId: string, uid: string): MatchSnapshot | null {
    const match = this.matches.get(matchId);
    if (!match) { return null; }
    if (match.series.playerA.id !== uid && match.series.playerB.id !== uid) {
      return null;
    }
    return this.toMatchSnapshot(match);
  }

  makeMove(matchId: string, uid: string, index: number): { ok: true; match: MatchSnapshot } | { ok: false; status: number; message: string } {
    const match = this.matches.get(matchId);
    if (!match) {
      return { ok: false, status: 404, message: 'Match not found.' };
    }
    if (match.series.playerA.id !== uid && match.series.playerB.id !== uid) {
      return { ok: false, status: 403, message: 'You are not a participant in this match.' };
    }
    return this.applyMoveInternal(match, uid, index);
  }

  private applyMoveInternal(match: InternalMatch, actorId: string, index: number): { ok: true; match: MatchSnapshot } | { ok: false; status: number; message: string } {
    if (match.roundSummary !== null || match.series.completed) {
      return { ok: false, status: 409, message: 'Round is already complete.' };
    }

    const activePlayer = match.turn === 'X' ? match.series.playerX : match.series.playerO;
    if (activePlayer.id !== actorId) {
      return { ok: false, status: 409, message: 'It is not your turn.' };
    }

    const nextBoard = placeMark(match.board, index, match.turn);
    if (!nextBoard) {
      return { ok: false, status: 400, message: 'That cell is already occupied or invalid.' };
    }

    match.board = nextBoard;
    match.updatedAt = Date.now();

    const result = inspectBoard(nextBoard);
    if (result.status === 'playing') {
      match.turn = match.turn === 'X' ? 'O' : 'X';
      this.emitMatchState(match);
      this.persistMatch(match);
      this.scheduleBotTurnIfNeeded(match);
      return { ok: true, match: this.toMatchSnapshot(match) };
    }

    const playersForRound = { x: match.series.playerX, o: match.series.playerO };
    const matchResult: MatchResult =
      result.status === 'draw' ? 'draw' : result.winner === 'X' ? 'win' : 'loss';

    match.series = recordRound(match.series, matchResult);
    match.roundSummary = {
      result,
      playersForRound,
      completed: match.series.completed,
    };

    if (match.series.completed) {
      if (match.isBotMatch && match.personaId) {
        const userResult = match.series.status === 'draw'
          ? 'draw'
          : match.series.winnerId === match.series.playerA.id ? 'win' : 'loss';
        this.opponentHistory.recordResult(
          match.series.playerA.id,
          getPersonaById(match.personaId),
          userResult,
        );
      }
      for (const player of [match.series.playerA, match.series.playerB]) {
        if (this.activeMatchByUid.get(player.id) === match.matchId) this.activeMatchByUid.delete(player.id);
      }
    }

    this.emitMatchState(match);
    this.persistMatch(match);
    return { ok: true, match: this.toMatchSnapshot(match) };
  }

  private scheduleBotTurnIfNeeded(match: InternalMatch): void {
    if (!match.isBotMatch || match.roundSummary !== null || match.series.completed) {
      return;
    }
    const personaId = match.personaId ?? match.series.playerB.id;
    const activePlayer = match.turn === 'X' ? match.series.playerX : match.series.playerO;
    if (activePlayer.id !== personaId) {
      return;
    }

    if (match.botTimer) {
      clearTimeout(match.botTimer);
    }

    const persona = getPersonaById(personaId);
    const span = Math.max(0, persona.maxDelayMs - persona.minDelayMs);
    const occupied = match.board.filter(Boolean).length;
    const pace = { patient: 0.8, bold: 0.2, quiet: 0.5, playful: 0.35, focused: 0.65 }[persona.temperament];
    const complexity = occupied < 2 || occupied > 6 ? 0.15 : 0.85;
    const delayMs = persona.minDelayMs + Math.round(span * (0.35 * pace + 0.35 * complexity + 0.3 * Math.random()));

    match.botTimer = setTimeout(() => {
      match.botTimer = null;
      const move = choosePersonaMove(match.board, match.turn, persona);
      if (move !== null) {
        this.applyMoveInternal(match, personaId, move);
      }
      const reactionRate = { quiet: 0, focused: 0.04, patient: 0.08, bold: 0.14, playful: 0.25 }[persona.temperament];
      if (Math.random() < reactionRate && match.roundSummary === null) {
        const reactionIds = ['thumbs_up', 'sweat_smile', 'clap'];
        const chosen = reactionIds[Math.floor(Math.random() * reactionIds.length)];
        this.sendComment(match.matchId, personaId, chosen);
      }
    }, delayMs);
    match.botTimer.unref?.();
  }

  advanceNextRound(matchId: string, uid: string): { ok: true; match: MatchSnapshot } | { ok: false; status: number; message: string } {
    const match = this.matches.get(matchId);
    if (!match) {
      return { ok: false, status: 404, message: 'Match not found.' };
    }
    if (match.series.playerA.id !== uid && match.series.playerB.id !== uid) {
      return { ok: false, status: 403, message: 'You are not a participant in this match.' };
    }
    if (match.series.completed || !match.roundSummary) {
      return { ok: false, status: 409, message: 'Cannot advance round right now.' };
    }

    if (!match.readyForNextRound.includes(uid)) {
      match.readyForNextRound.push(uid);
    }

    const requiredReady = match.isBotMatch ? 1 : 2;
    if (match.readyForNextRound.length >= requiredReady) {
      match.series = startNextRound(match.series);
      match.board = emptyBoard();
      match.turn = 'X';
      match.roundSummary = null;
      match.readyForNextRound = [];
      match.updatedAt = Date.now();
      this.emitMatchState(match);
      this.persistMatch(match);
      this.scheduleBotTurnIfNeeded(match);
    } else {
      match.updatedAt = Date.now();
      this.emitMatchState(match);
      this.persistMatch(match);
    }

    return { ok: true, match: this.toMatchSnapshot(match) };
  }

  requestRematch(matchId: string, uid: string): { ok: true; match: MatchSnapshot; newMatch?: MatchSnapshot } | { ok: false; status: number; message: string } {
    const match = this.matches.get(matchId);
    if (!match) {
      return { ok: false, status: 404, message: 'Match not found.' };
    }
    if (match.series.playerA.id !== uid && match.series.playerB.id !== uid) {
      return { ok: false, status: 403, message: 'You are not a participant in this match.' };
    }
    if (!match.series.completed) {
      return { ok: false, status: 409, message: 'Match is not completed yet.' };
    }
    if (match.source === 'friend' && match.rematchMatchId) {
      const existingRematch = this.matches.get(match.rematchMatchId);
      if (existingRematch) {
        return { ok: true, match: this.toMatchSnapshot(match), newMatch: this.toMatchSnapshot(existingRematch) };
      }
    }

    // Online matches: "Play Again" starts a fresh matchmaking cycle so the player
    // is paired with a different human whenever another one is available, instead
    // of instantly rematching the same opponent. Falling back to the same player
    // happens naturally when nobody else is waiting in the queue.
    if (match.source === 'online') {
      if (!match.rematchRequestedBy.includes(uid)) {
        match.rematchRequestedBy.push(uid);
      }
      match.updatedAt = Date.now();
      const self = match.series.playerA.id === uid ? match.series.playerA : match.series.playerB;
      const requeue = this.joinQueue(
        { uid: self.id, name: self.name, avatarId: self.avatarId, photoUrl: self.photoUrl },
        match.format,
      );
      if (requeue.status === 'matched' && requeue.match) {
        // Each participant requeues independently. Never share their new match ID.
        this.persistMatch(match);
        return { ok: true, match: this.toMatchSnapshot(match), newMatch: requeue.match };
      }
      this.emitMatchState(match);
      this.persistMatch(match);
      return { ok: true, match: this.toMatchSnapshot(match) };
    }

    if (!match.rematchRequestedBy.includes(uid)) {
      match.rematchRequestedBy.push(uid);
    }

    const required = match.isBotMatch ? 1 : 2;
    if (match.rematchRequestedBy.length >= required) {
      const nextMatch = this.createMatch({
        source: match.source,
        roomCode: match.roomCode,
        format: match.format,
        playerA: { ...match.series.playerA, mark: 'X' },
        playerB: { ...match.series.playerB, mark: 'O' },
        isBotMatch: match.isBotMatch,
        personaId: match.personaId,
      });
      match.rematchMatchId = nextMatch.matchId;
      match.updatedAt = Date.now();
      this.persistMatch(match);

      const oldSnap = this.toMatchSnapshot(match);
      const newSnap = this.toMatchSnapshot(nextMatch);
      this.emitToUser(match.series.playerA.id, { type: 'rematch_created', previousMatchId: match.matchId, match: newSnap });
      if (!match.isBotMatch) {
        this.emitToUser(match.series.playerB.id, { type: 'rematch_created', previousMatchId: match.matchId, match: newSnap });
      }
      return { ok: true, match: oldSnap, newMatch: newSnap };
    }

    match.updatedAt = Date.now();
    this.emitMatchState(match);
    this.persistMatch(match);
    return { ok: true, match: this.toMatchSnapshot(match) };
  }

  sendComment(matchId: string, uid: string, commentId: string): { ok: true; event: QuickCommentEvent } | { ok: false; status: number; message: string } {
    const match = this.matches.get(matchId);
    if (!match) {
      return { ok: false, status: 404, message: 'Match not found.' };
    }
    const isPlayerA = match.series.playerA.id === uid;
    const isPlayerB = match.series.playerB.id === uid;
    if (!isPlayerA && !isPlayerB) {
      return { ok: false, status: 403, message: 'You are not in this match.' };
    }

    const text = QUICK_COMMENTS.get(commentId);
    if (!text) {
      return { ok: false, status: 400, message: 'Invalid preset comment.' };
    }

    const now = Date.now();
    const lastSent = match.commentCooldowns.get(uid) ?? 0;
    if (now - lastSent < COMMENT_COOLDOWN_MS) {
      return { ok: false, status: 429, message: 'Wait a moment before sending another comment.' };
    }
    match.commentCooldowns.set(uid, now);

    const senderName = isPlayerA ? match.series.playerA.name : match.series.playerB.name;
    const event: QuickCommentEvent = {
      eventId: crypto.randomUUID(),
      commentId,
      senderId: uid,
      senderName,
      text,
      createdAt: now,
    };

    match.lastComment = event;
    match.updatedAt = now;

    this.emitToUser(match.series.playerA.id, { type: 'comment_received', matchId: match.matchId, comment: event });
    if (!match.isBotMatch) {
      this.emitToUser(match.series.playerB.id, { type: 'comment_received', matchId: match.matchId, comment: event });
    }

    return { ok: true, event };
  }

  leaveMatch(matchId: string, uid: string): void {
    const match = this.matches.get(matchId);
    if (!match) { return; }
    if (match.series.playerA.id !== uid && match.series.playerB.id !== uid) { return; }

    if (this.activeMatchByUid.get(uid) === matchId) this.activeMatchByUid.delete(uid);
    if (match.isBotMatch) {
      if (match.botTimer) { clearTimeout(match.botTimer); match.botTimer = null; }
      this.matches.delete(matchId);
      void this.persistence?.deleteMatch(matchId);
      return;
    }

    if (!match.series.completed) {
      const opponentId = match.series.playerA.id === uid ? match.series.playerB.id : match.series.playerA.id;
      this.emitToUser(opponentId, {
        type: 'opponent_left',
        matchId: match.matchId,
        leftPlayerId: uid,
      });
    }
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (room.status === 'waiting' && now > room.expiresAt) {
        if (room.timer) { clearTimeout(room.timer); }
        this.roomByHostUid.delete(room.host.id);
        this.rooms.delete(code);
      }
    }
    for (const [matchId, match] of this.matches.entries()) {
      if (now - match.updatedAt > MATCH_TTL_MS) {
        if (match.botTimer) { clearTimeout(match.botTimer); }
        if (this.activeMatchByUid.get(match.series.playerA.id) === matchId) {
          this.activeMatchByUid.delete(match.series.playerA.id);
        }
        if (this.activeMatchByUid.get(match.series.playerB.id) === matchId) {
          this.activeMatchByUid.delete(match.series.playerB.id);
        }
        this.matches.delete(matchId);
        void this.persistence?.deleteMatch(matchId);
      }
    }
  }
}
