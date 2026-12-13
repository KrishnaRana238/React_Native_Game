import pg from 'pg';
import type { Pool as PgPool, QueryResultRow } from 'pg';

const { Pool } = pg;

export interface MatchSnapshotLike {
  matchId: string;
  source: string;
  roomCode: string | null;
  format: string;
  board: unknown;
  turn: string;
  series: {
    status: string;
    winnerId: string | null;
    playerAWins: number;
    playerBWins: number;
    draws: number;
    playerA: { id: string };
    playerB: { id: string };
  };
  isBotMatch: boolean;
  updatedAt: number;
}

export interface PersistedMatch {
  snapshot: MatchSnapshotLike;
  personaId: string | null;
}

export interface OpponentHistoryData {
  recentOpponentIds: string[];
  encounteredOpponentIds: string[];
  skillRating: number;
  matchesPlayed: number;
}

export interface ProfileData {
  name: string;
  avatarId: string | null;
  photoUrl: string | null;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS user_profiles (
  uid TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Player',
  avatar_id TEXT,
  photo_url TEXT,
  skill_rating INTEGER NOT NULL DEFAULT 1000,
  matches_played INTEGER NOT NULL DEFAULT 0,
  recent_opponent_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  encountered_opponent_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS matches (
  match_id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  room_code TEXT,
  format TEXT NOT NULL,
  board JSONB NOT NULL,
  turn TEXT NOT NULL,
  series JSONB NOT NULL,
  is_bot_match BOOLEAN NOT NULL DEFAULT false,
  persona_id TEXT,
  player_a_id TEXT,
  player_b_id TEXT,
  status TEXT NOT NULL DEFAULT 'playing',
  winner_id TEXT,
  player_a_wins INTEGER NOT NULL DEFAULT 0,
  player_b_wins INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS human_opponents (
  uid TEXT PRIMARY KEY,
  recent_opponent_uids JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS matches_updated_idx ON matches (updated_at DESC);
CREATE INDEX IF NOT EXISTS matches_player_a_idx ON matches (player_a_id);
CREATE INDEX IF NOT EXISTS matches_player_b_idx ON matches (player_b_id);
CREATE INDEX IF NOT EXISTS matches_status_idx ON matches (status);
`;

/**
 * Persistent storage for user profiles, opponent history and match records.
 *
 * The service keeps its live state in memory for real-time play, and mirrors
 * authoritative records here so data survives restarts and redeployments.
 * When DATABASE_URL is absent (local development) every method degrades to a
 * no-op, so the API keeps working exactly as before.
 */
export class GamePersistence {
  private pool: PgPool | null = null;
  private degradedLogged = false;

  readonly ready: Promise<boolean>;

  constructor(connectionString: string | undefined = process.env.DATABASE_URL) {
    if (!connectionString) {
      this.ready = Promise.resolve(false);
      console.warn('[persistence] DATABASE_URL not set - running with in-memory storage only');
      return;
    }
    const isLocal = /(^|@)(localhost|127\.0\.0\.1)/.test(connectionString);
    this.pool = new Pool({
      connectionString,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    this.pool.on('error', (err) => console.error('[persistence] idle client error:', err.message));
    this.ready = this.init();
  }

  private get enabled(): boolean {
    return this.pool !== null;
  }

  private async init(): Promise<boolean> {
    try {
      await this.pool!.query(SCHEMA_SQL);
      console.info('[persistence] schema ready');
      return true;
    } catch (error) {
      this.degrade(error);
      return false;
    }
  }

  private degrade(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    if (!this.degradedLogged) {
      console.error('[persistence] database unavailable, continuing in memory:', message);
      this.degradedLogged = true;
    }
  }

  private async run<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
    if (!this.pool) { return []; }
    try {
      const result = await this.pool.query<T>(text, params);
      return result.rows;
    } catch (error) {
      this.degrade(error);
      return [];
    }
  }

  private snapshotFields(snapshot: MatchSnapshotLike, personaId: string | null): unknown[] {
    const series = snapshot.series;
    return [
      snapshot.matchId,
      snapshot.source,
      snapshot.roomCode,
      snapshot.format,
      JSON.stringify(snapshot.board ?? []),
      snapshot.turn,
      JSON.stringify(series),
      snapshot.isBotMatch,
      personaId,
      series.playerA?.id ?? null,
      series.playerB?.id ?? null,
      series.status,
      series.winnerId,
      series.playerAWins ?? 0,
      series.playerBWins ?? 0,
      series.draws ?? 0,
      JSON.stringify(snapshot),
      new Date(snapshot.updatedAt ?? Date.now()),
    ];
  }

  async saveMatch(snapshot: MatchSnapshotLike, personaId: string | null): Promise<void> {
    if (!this.pool) { return; }
    await this.run(
      `INSERT INTO matches (
         match_id, source, room_code, format, board, turn, series, is_bot_match, persona_id,
         player_a_id, player_b_id, status, winner_id, player_a_wins, player_b_wins, draws,
         snapshot, updated_at
       ) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18)
       ON CONFLICT (match_id) DO UPDATE SET
         board = EXCLUDED.board,
         turn = EXCLUDED.turn,
         series = EXCLUDED.series,
         status = EXCLUDED.status,
         winner_id = EXCLUDED.winner_id,
         player_a_wins = EXCLUDED.player_a_wins,
         player_b_wins = EXCLUDED.player_b_wins,
         draws = EXCLUDED.draws,
         snapshot = EXCLUDED.snapshot,
         updated_at = EXCLUDED.updated_at`,
      this.snapshotFields(snapshot, personaId),
    );
  }

  async deleteMatch(matchId: string): Promise<void> {
    await this.run('DELETE FROM matches WHERE match_id = $1', [matchId]);
  }

  async loadRecentMatches(withinMs: number): Promise<PersistedMatch[]> {
    const cutoff = new Date(Date.now() - withinMs);
    const rows = await this.run<{ snapshot: MatchSnapshotLike; persona_id: string | null }>(
      'SELECT snapshot, persona_id FROM matches WHERE updated_at >= $1 ORDER BY updated_at DESC LIMIT 500',
      [cutoff],
    );
    return rows.map((row) => ({ snapshot: row.snapshot, personaId: row.persona_id }));
  }

  async pruneExpiredMatches(cutoffMs: number): Promise<number> {
    const rows = await this.run<{ match_id: string }>(
      'DELETE FROM matches WHERE updated_at < $1 RETURNING match_id',
      [new Date(Date.now() - cutoffMs)],
    );
    return rows.length;
  }

  async touchProfile(uid: string, profile: ProfileData): Promise<void> {
    await this.run(
      `INSERT INTO user_profiles (uid, name, avatar_id, photo_url, updated_at)
       VALUES ($1,$2,$3,$4, now())
       ON CONFLICT (uid) DO UPDATE SET
         name = EXCLUDED.name,
         avatar_id = EXCLUDED.avatar_id,
         photo_url = EXCLUDED.photo_url,
         updated_at = now()`,
      [uid, profile.name, profile.avatarId, profile.photoUrl],
    );
  }

  async saveOpponentHistory(uid: string, history: OpponentHistoryData): Promise<void> {
    await this.run(
      `INSERT INTO user_profiles (
         uid, skill_rating, matches_played, recent_opponent_ids, encountered_opponent_ids, updated_at
       ) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb, now())
       ON CONFLICT (uid) DO UPDATE SET
         skill_rating = EXCLUDED.skill_rating,
         matches_played = EXCLUDED.matches_played,
         recent_opponent_ids = EXCLUDED.recent_opponent_ids,
         encountered_opponent_ids = EXCLUDED.encountered_opponent_ids,
         updated_at = now()`,
      [
        uid,
        history.skillRating,
        history.matchesPlayed,
        JSON.stringify(history.recentOpponentIds),
        JSON.stringify(history.encounteredOpponentIds),
      ],
    );
  }

  async loadAllOpponentHistories(): Promise<Record<string, OpponentHistoryData>> {
    const rows = await this.run<{
      uid: string;
      skill_rating: number;
      matches_played: number;
      recent_opponent_ids: unknown;
      encountered_opponent_ids: unknown;
    }>('SELECT uid, skill_rating, matches_played, recent_opponent_ids, encountered_opponent_ids FROM user_profiles');
    const out: Record<string, OpponentHistoryData> = {};
    for (const row of rows) {
      out[row.uid] = {
        skillRating: row.skill_rating,
        matchesPlayed: row.matches_played,
        recentOpponentIds: Array.isArray(row.recent_opponent_ids) ? (row.recent_opponent_ids as string[]) : [],
        encounteredOpponentIds: Array.isArray(row.encountered_opponent_ids) ? (row.encountered_opponent_ids as string[]) : [],
      };
    }
    return out;
  }

  /** Persist the sliding window of human opponents a player recently faced. */
  async saveHumanOpponents(uid: string, recentOpponentUids: string[]): Promise<void> {
    await this.run(
      `INSERT INTO human_opponents (uid, recent_opponent_uids, updated_at)
       VALUES ($1,$2::jsonb, now())
       ON CONFLICT (uid) DO UPDATE SET
         recent_opponent_uids = EXCLUDED.recent_opponent_uids,
         updated_at = now()`,
      [uid, JSON.stringify(recentOpponentUids)],
    );
  }

  async loadAllHumanOpponents(): Promise<Record<string, string[]>> {
    const rows = await this.run<{ uid: string; recent_opponent_uids: unknown }>(
      'SELECT uid, recent_opponent_uids FROM human_opponents',
    );
    const out: Record<string, string[]> = {};
    for (const row of rows) {
      out[row.uid] = Array.isArray(row.recent_opponent_uids) ? (row.recent_opponent_uids as string[]) : [];
    }
    return out;
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
    }
  }
}
