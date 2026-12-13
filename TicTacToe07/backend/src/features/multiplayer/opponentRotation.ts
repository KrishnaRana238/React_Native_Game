import fs from 'node:fs';
import path from 'node:path';
import { OPPONENT_PERSONAS, OpponentPersona } from './gameEngine.js';
import type { GamePersistence } from './persistence.js';

export interface OpponentHistory {
  recentOpponentIds: string[];
  encounteredOpponentIds: string[];
  skillRating: number;
  matchesPlayed: number;
}

type HistoryFile = Record<string, OpponentHistory>;

export class OpponentHistoryStore {
  private readonly filePath: string;
  private histories: HistoryFile;
  private readonly persistence: GamePersistence | null;

  constructor(
    filePath = process.env.OPPONENT_HISTORY_FILE ?? path.resolve(process.cwd(), 'data', 'opponent-history.json'),
    persistence: GamePersistence | null = null,
  ) {
    this.filePath = filePath;
    this.persistence = persistence;
    this.histories = this.readFile();
  }

  /** Load persisted skill ratings and opponent rotation from the database. */
  async hydrateFromDatabase(): Promise<void> {
    if (!this.persistence) { return; }
    const stored = await this.persistence.loadAllOpponentHistories();
    let merged = 0;
    for (const [uid, data] of Object.entries(stored)) {
      const local = this.histories[uid];
      if (local && (local.matchesPlayed ?? 0) > (data.matchesPlayed ?? 0)) { continue; }
      this.histories[uid] = {
        skillRating: data.skillRating ?? 1000,
        matchesPlayed: data.matchesPlayed ?? 0,
        recentOpponentIds: data.recentOpponentIds ?? [],
        encounteredOpponentIds: data.encounteredOpponentIds ?? [],
      };
      merged += 1;
    }
    if (merged > 0) {
      console.info(`[persistence] loaded ${merged} player progression record(s) from database`);
    }
  }

  get(userId: string): OpponentHistory {
    const stored = this.histories[userId];
    return stored
      ? { ...stored, encounteredOpponentIds: stored.encounteredOpponentIds ?? stored.recentOpponentIds ?? [] }
      : { recentOpponentIds: [], encounteredOpponentIds: [], skillRating: 1000, matchesPlayed: 0 };
  }

  select(userId: string, random: () => number = Math.random): OpponentPersona {
    const history = this.get(userId);
    const recent = new Set(history.recentOpponentIds.slice(-10));
    const encountered = new Set(history.encounteredOpponentIds);
    const unseen = OPPONENT_PERSONAS.filter(persona => !encountered.has(persona.id));
    const recentSafe = OPPONENT_PERSONAS.filter(persona => !recent.has(persona.id));
    // Keep identity coverage first. Within that pool vary the visible animal,
    // opening strategy and pace, even for profiles with similar ratings.
    const candidates = unseen.length ? unseen : recentSafe.length ? recentSafe : [...OPPONENT_PERSONAS];
    const recentProfiles = history.recentOpponentIds.slice(-9).map(id => OPPONENT_PERSONAS.find(p => p.id === id));
    const previous = recentProfiles[recentProfiles.length - 1];
    const icons = new Set(recentProfiles.map(p => p?.avatarEmoji));
    const fresh = candidates.filter(p => !icons.has(p.avatarEmoji));
    const pool = fresh.length ? fresh : candidates;
    const skillWindow = Math.max(400, 700 - Math.min(history.matchesPlayed, 30) * 10);
    const weighted = pool.map(persona => ({
      persona,
      weight: (persona.strategy.style === previous?.strategy.style ? 0.22 : 1)
        * (persona.temperament === previous?.temperament ? 0.6 : 1)
        * (persona.avatarEmoji === previous?.avatarEmoji ? 0.05 : 1)
        * Math.exp(-Math.pow(persona.strategy.skillRating - history.skillRating, 2) / (2 * skillWindow * skillWindow)),
    }));
    const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
    let selection = random() * totalWeight;
    for (const item of weighted) {
      selection -= item.weight;
      if (selection <= 0) {
        this.remember(userId, item.persona.id);
        return item.persona;
      }
    }
    const last = weighted[weighted.length - 1].persona;
    this.remember(userId, last.id);
    return last;
  }

  recordResult(userId: string, opponent: OpponentPersona, result: 'win' | 'loss' | 'draw'): void {
    const history = this.get(userId);
    const expected = 1 / (1 + Math.pow(10, (opponent.strategy.skillRating - history.skillRating) / 400));
    const actual = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
    this.histories[userId] = {
      ...history,
      skillRating: Math.max(400, Math.min(2200, Math.round(history.skillRating + 24 * (actual - expected)))),
      matchesPlayed: history.matchesPlayed + 1,
    };
    this.persist(userId);
  }

  private remember(userId: string, personaId: string): void {
    const history = this.get(userId);
    this.histories[userId] = {
      ...history,
      recentOpponentIds: [...history.recentOpponentIds.filter(id => id !== personaId), personaId].slice(-10),
      encounteredOpponentIds: history.encounteredOpponentIds.includes(personaId)
        ? history.encounteredOpponentIds
        : [...history.encounteredOpponentIds, personaId],
    };
    this.persist(userId);
  }

  private readFile(): HistoryFile {
    try {
      const raw: unknown = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        return raw as HistoryFile;
      }
    } catch {
      // First run, missing file, or an unreadable old file starts with fresh local rotation data.
    }
    return {};
  }

  private persist(userId?: string): void {
    this.persistToFile();
    if (this.persistence && userId) {
      void this.persistence.saveOpponentHistory(userId, this.get(userId));
    }
  }

  private persistToFile(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(temporaryPath, JSON.stringify(this.histories), { mode: 0o600 });
      fs.renameSync(temporaryPath, this.filePath);
    } catch {
      // A read-only or ephemeral filesystem must not break online play; the
      // database copy remains the durable source of truth in production.
    }
  }
}
