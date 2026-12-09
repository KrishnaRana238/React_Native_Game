import { signInAnonymously, signInWithCustomToken } from 'firebase/auth';
import { AUTH_API_URL, isAuthApiConfigured } from '../../config/auth';
import { getFirebaseServices } from '../firebase/client';
import {
  MatchFormat,
  MultiplayerMatchSnapshot,
  PlayerProfile,
  PrivateRoomSnapshot,
  QuickCommentEvent,
} from '../../types/models';

const baseHttpUrl = () => {
  if (!isAuthApiConfigured) {
    throw new Error('Online play is unavailable until a secure game server is configured.');
  }
  if (!__DEV__ && !AUTH_API_URL.startsWith('https://')) {
    throw new Error('Online play requires a secure HTTPS game server.');
  }
  return AUTH_API_URL.replace(/\/$/, '');
};
const baseWsUrl = () => baseHttpUrl().replace(/^http(s?):/, 'ws$1:') + '/ws';

export async function ensureAuthToken(profile: PlayerProfile | null): Promise<string> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured.');
  }

  let user = services.auth.currentUser;
  if (!user && profile?.provider === 'guest') {
    try {
      user = (await signInAnonymously(services.auth)).user;
    } catch {
      if (!isAuthApiConfigured) {
        throw new Error('Online play requires an internet connection and a configured game server.');
      }
      const res = await fetch(`${baseHttpUrl()}/auth/guest/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: profile.displayName }),
      });
      if (res.ok) {
        const data = (await res.json()) as { customToken?: string };
        if (data.customToken) {
          user = (await signInWithCustomToken(services.auth, data.customToken)).user;
        }
      }
    }
  }

  if (!user) {
    throw new Error('Please sign in to play online or with friends.');
  }

  return user.getIdToken();
}

function playerBody(profile: PlayerProfile) {
  return {
    name: profile.displayName,
    avatarId: profile.avatarId,
    photoUrl: profile.photoUrl,
  };
}

async function apiRequest<T>(
  path: string,
  profile: PlayerProfile | null,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = await ensureAuthToken(profile);
  const res = await fetch(`${baseHttpUrl()}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as { message?: string } & T;
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

export const multiplayerApi = {
  getActiveState(profile: PlayerProfile | null) {
    return apiRequest<{
      match: MultiplayerMatchSnapshot | null;
      room: PrivateRoomSnapshot | null;
      inQueue: boolean;
    }>('/api/matches/active', profile);
  },

  joinMatchmaking(profile: PlayerProfile, format: MatchFormat) {
    return apiRequest<{
      status: 'queued' | 'matched';
      match?: MultiplayerMatchSnapshot;
    }>('/api/matchmaking/join', profile, {
      method: 'POST',
      body: { format, ...playerBody(profile) },
    });
  },

  leaveMatchmaking(profile: PlayerProfile | null) {
    return apiRequest<{ ok: boolean }>('/api/matchmaking/leave', profile, {
      method: 'POST',
      body: {},
    });
  },

  getMatchmakingStatus(profile: PlayerProfile | null) {
    return apiRequest<{
      status: 'idle' | 'queued' | 'matched';
      match?: MultiplayerMatchSnapshot;
    }>('/api/matchmaking/status', profile);
  },

  createRoom(profile: PlayerProfile, format: MatchFormat) {
    return apiRequest<{ room: PrivateRoomSnapshot }>('/api/rooms', profile, {
      method: 'POST',
      body: { format, ...playerBody(profile) },
    });
  },

  getRoom(profile: PlayerProfile | null, code: string) {
    return apiRequest<{ room: PrivateRoomSnapshot }>(`/api/rooms/${encodeURIComponent(code)}`, profile);
  },

  joinRoom(profile: PlayerProfile, code: string) {
    return apiRequest<{ room: PrivateRoomSnapshot; match: MultiplayerMatchSnapshot }>(
      `/api/rooms/${encodeURIComponent(code)}/join`,
      profile,
      { method: 'POST', body: playerBody(profile) },
    );
  },

  cancelRoom(profile: PlayerProfile | null, code: string) {
    return apiRequest<{ ok: boolean }>(`/api/rooms/${encodeURIComponent(code)}`, profile, {
      method: 'DELETE',
    });
  },

  getMatch(profile: PlayerProfile | null, matchId: string) {
    return apiRequest<{ match: MultiplayerMatchSnapshot }>(
      `/api/matches/${encodeURIComponent(matchId)}`,
      profile,
    );
  },

  makeMove(profile: PlayerProfile | null, matchId: string, index: number) {
    return apiRequest<{ match: MultiplayerMatchSnapshot }>(
      `/api/matches/${encodeURIComponent(matchId)}/move`,
      profile,
      { method: 'POST', body: { index } },
    );
  },

  nextRound(profile: PlayerProfile | null, matchId: string) {
    return apiRequest<{ match: MultiplayerMatchSnapshot }>(
      `/api/matches/${encodeURIComponent(matchId)}/next-round`,
      profile,
      { method: 'POST', body: {} },
    );
  },

  requestRematch(profile: PlayerProfile | null, matchId: string) {
    return apiRequest<{
      match: MultiplayerMatchSnapshot;
      newMatch: MultiplayerMatchSnapshot | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/rematch`, profile, {
      method: 'POST',
      body: {},
    });
  },

  sendComment(profile: PlayerProfile | null, matchId: string, commentId: string) {
    return apiRequest<{ comment: QuickCommentEvent }>(
      `/api/matches/${encodeURIComponent(matchId)}/comment`,
      profile,
      { method: 'POST', body: { commentId } },
    );
  },

  leaveMatch(profile: PlayerProfile | null, matchId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/leave`,
      profile,
      { method: 'POST', body: {} },
    );
  },
};

export type MultiplayerWsEvent =
  | { type: 'auth_ok'; uid: string }
  | { type: 'auth_error'; message: string }
  | { type: 'matchmaking_matched'; match: MultiplayerMatchSnapshot }
  | { type: 'room_updated'; room: PrivateRoomSnapshot }
  | { type: 'room_matched'; room: PrivateRoomSnapshot; match: MultiplayerMatchSnapshot }
  | { type: 'match_state'; match: MultiplayerMatchSnapshot }
  | { type: 'rematch_created'; previousMatchId: string; match: MultiplayerMatchSnapshot }
  | { type: 'comment_received'; matchId: string; comment: QuickCommentEvent }
  | { type: 'opponent_left'; matchId: string; leftPlayerId: string }
  | { type: 'action_error'; action: string; message: string }
  | { type: 'pong'; ts: number };

export class MultiplayerSocket {
  private ws: WebSocket | null = null;
  private closedByCaller = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private onEvent: (event: MultiplayerWsEvent) => void;
  private onStatus: (connected: boolean) => void;
  private getProfile: () => PlayerProfile | null;

  constructor(params: {
    getProfile: () => PlayerProfile | null;
    onEvent: (event: MultiplayerWsEvent) => void;
    onStatus?: (connected: boolean) => void;
  }) {
    this.getProfile = params.getProfile;
    this.onEvent = params.onEvent;
    this.onStatus = params.onStatus ?? (() => undefined);
  }

  connect(): void {
    this.closedByCaller = false;
    this.openSocket();
  }

  private async openSocket(): Promise<void> {
    if (this.closedByCaller) { return; }
    if (!isAuthApiConfigured || (!__DEV__ && !AUTH_API_URL.startsWith('https://'))) {
      this.onStatus(false);
      return;
    }
    let token: string;
    try {
      token = await ensureAuthToken(this.getProfile());
    } catch {
      this.scheduleReconnect();
      return;
    }
    if (this.closedByCaller) { return; }

    try {
      const ws = new WebSocket(baseWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token }));
        this.startHeartbeat();
      };

      ws.onmessage = event => {
        try {
          const parsed = JSON.parse(String(event.data)) as MultiplayerWsEvent;
          if (parsed.type === 'auth_ok') {
            this.onStatus(true);
          }
          this.onEvent(parsed);
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onerror = () => {
        this.onStatus(false);
      };

      ws.onclose = () => {
        this.stopHeartbeat();
        this.onStatus(false);
        this.ws = null;
        if (!this.closedByCaller) {
          this.scheduleReconnect();
        }
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.send({ type: 'ping' });
    }, 15_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.closedByCaller || this.reconnectTimer) { return; }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.openSocket();
    }, 1500);
  }

  send(payload: unknown): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  disconnect(): void {
    this.closedByCaller = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopHeartbeat();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.onStatus(false);
  }
}
