import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { HomeScreen } from '../src/screens/HomeScreen';
import { MatchScoreboard } from '../src/components/game/MatchScoreboard';
import { getMatchmakingStatus } from '../src/features/multiplayer/matchmakingStatus';

type TestPlayer = { id: string; isBot?: boolean };
type TestMatch = {
  matchId: string;
  source: 'online' | 'friend';
  format: 'single' | 'bestOf3' | 'bestOf5';
  isBotMatch: boolean;
  board: Array<string | null>;
  series: { playerA: TestPlayer; playerB: TestPlayer };
};
type TestIdentity = { uid: string; name: string; avatarId: 'fox' | 'owl' | 'star' | 'cat' };
type TestStore = {
  dispose(): void;
  joinQueue(user: TestIdentity, format: TestMatch['format']): { status: 'queued' | 'matched'; match?: TestMatch };
  leaveQueue(uid: string): boolean;
  getQueueStatus(uid: string): { status: 'idle' | 'queued' | 'matched'; match?: TestMatch };
  makeMove(matchId: string, uid: string, index: number): { ok: boolean };
  getMatch(matchId: string, uid: string): TestMatch | null;
  createPrivateRoom(user: TestIdentity, format: TestMatch['format']): { code: string; inviteLink: string; status: string };
  joinPrivateRoom(code: string, user: TestIdentity): { ok: boolean; match?: TestMatch };
};
type EnginePlayer = { id: string; name: string; avatarId: TestIdentity['avatarId']; mark: 'X' | 'O'; avatarEmoji?: string; avatarColor?: string; isBot?: boolean };
type TestSeries = {
  format: TestMatch['format'];
  completed: boolean;
  status: 'playing' | 'won' | 'draw';
  winnerId: string | null;
  draws: number;
  completedRounds: number;
  playerA: EnginePlayer;
  playerB: EnginePlayer;
  playerX: EnginePlayer;
};
type TestEngine = {
  createSeries(playerA: EnginePlayer, playerB: EnginePlayer, format: TestMatch['format']): TestSeries;
  recordRound(series: TestSeries, result: 'win' | 'loss' | 'draw'): TestSeries;
  startNextRound(series: TestSeries): TestSeries;
};

const { MultiplayerStore } = jest.requireActual('../backend/src/features/multiplayer/matchStore') as {
  MultiplayerStore: new (history?: unknown) => TestStore;
};
const { OPPONENT_PERSONAS } = jest.requireActual('../backend/src/features/multiplayer/gameEngine') as {
  OPPONENT_PERSONAS: Array<{
    id: string;
    username: string;
    avatarEmoji: string;
    avatarColor: string;
    difficulty: string;
    strategy: { style: string; skillRating: number; winAccuracy: number; blockAccuracy: number; forkChance: number; mistakeRate: number };
    minDelayMs: number;
    maxDelayMs: number;
  }>;
};
const { OpponentHistoryStore } = jest.requireActual('../backend/src/features/multiplayer/opponentRotation') as {
  OpponentHistoryStore: new (filePath?: string) => {
    select(userId: string, random?: () => number): { id: string };
    get(userId: string): { recentOpponentIds: string[]; encounteredOpponentIds: string[]; skillRating: number; matchesPlayed: number };
    recordResult(userId: string, opponent: { strategy: { skillRating: number } }, result: 'win' | 'loss' | 'draw'): void;
  };
};
const fs = jest.requireActual('fs') as { unlinkSync(filePath: string): void };
const { createSeries, recordRound, startNextRound } = jest.requireActual('../backend/src/features/multiplayer/gameEngine') as TestEngine;

jest.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    profile: {
      id: 'human-1',
      displayName: 'Player One',
      username: 'player_one',
      avatarId: 'comet',
      provider: 'guest',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    statistics: { wins: 0, totalMatches: 0 },
  }),
}));

jest.mock('../src/components/common/BrandHeader', () => ({ BrandHeader: () => null }));

describe('main game mode menu', () => {
  it('exposes exactly Pass & Play, Play Online, and Play With Friend as game modes', () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<HomeScreen theme="midnight" navigate={jest.fn()} />);
    });
    const labels = [...new Set(renderer.root
      .findAll(node => node.props.accessibilityRole === 'button')
      .map(node => node.props.accessibilityLabel)
      .filter(label => ['PASS & PLAY', 'PLAY ONLINE', 'PLAY WITH FRIEND', 'PLAY VS AI'].includes(label)))];

    expect(labels).toEqual(['PASS & PLAY', 'PLAY ONLINE', 'PLAY WITH FRIEND']);
    ReactTestRenderer.act(() => renderer.unmount());
  });
});

describe('online matchmaking status progression', () => {
  it('uses the requested stages and continues with natural search messages after 20 seconds', () => {
    expect(getMatchmakingStatus(0)).toBe('CONNECTING TO SERVER...');
    expect(getMatchmakingStatus(4)).toBe('CONNECTING TO SERVER...');
    expect(getMatchmakingStatus(5)).toBe('SEARCHING FOR OPPONENTS...');
    expect(getMatchmakingStatus(11)).toBe('SEARCHING FOR OPPONENTS...');
    expect(getMatchmakingStatus(12)).toBe('PREPARING YOUR MATCH...');
    expect(getMatchmakingStatus(19)).toBe('PREPARING YOUR MATCH...');
    expect(getMatchmakingStatus(20)).toBe('STILL SEARCHING FOR OPPONENTS...');
    expect(getMatchmakingStatus(24)).toBe('CHECKING FOR AVAILABLE PLAYERS...');
    expect(getMatchmakingStatus(28)).toBe('KEEPING YOUR PLACE IN THE MATCHMAKING QUEUE...');
  });
});

describe('online opponent presentation', () => {
  it('shows the fallback profile avatar and name without BOT or robot labels', () => {
    const playerA: EnginePlayer = { id: 'human-ui', name: 'Player One', avatarId: 'fox', mark: 'X' };
    const playerB = {
      id: 'persona_001', name: 'Aarav_01', avatarId: 'star' as const,
      avatarEmoji: '🦊', avatarColor: '#385B75', mark: 'O' as const,
      isBot: true,
    };
    const series = createSeries(playerA, playerB, 'bestOf3');
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<MatchScoreboard series={series as never} activeComment={null} />);
    });
    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain('Aarav_01');
    expect(rendered).toContain('🦊');
    expect(rendered).not.toMatch(/\bBOT\b|Tactix BOT|🤖/);
    ReactTestRenderer.act(() => renderer.unmount());
  });
});

describe('authenticated matchmaking store', () => {
  let store: TestStore;
  let historyFile: string;

  beforeEach(() => {
    jest.useFakeTimers();
    historyFile = `/tmp/tictactoe07-opponents-${Date.now()}-${Math.random().toString(16).slice(2)}.json`;
    store = new MultiplayerStore(new OpponentHistoryStore(historyFile));
  });

  afterEach(() => {
    store.dispose();
    jest.useRealTimers();
    try { fs.unlinkSync(historyFile); } catch { /* test may not have created a persisted history */ }
  });

  it('pairs two different compatible players once and gives both the same match', () => {
    const first: TestIdentity = { uid: 'human-a', name: 'Ari', avatarId: 'fox' };
    const second: TestIdentity = { uid: 'human-b', name: 'Bea', avatarId: 'owl' };

    expect(store.joinQueue(first, 'bestOf3')).toMatchObject({ status: 'queued' });
    const joined = store.joinQueue(second, 'bestOf3');

    expect(joined.status).toBe('matched');
    expect(joined.match).toMatchObject({
      source: 'online',
      format: 'bestOf3',
      isBotMatch: false,
      series: { playerA: { id: 'human-a' }, playerB: { id: 'human-b' } },
    });
    expect(store.getQueueStatus(first.uid)).toMatchObject({ status: 'matched', match: { matchId: joined.match?.matchId } });
    expect(store.joinQueue(first, 'bestOf3')).toMatchObject({ status: 'matched', match: { matchId: joined.match?.matchId } });
  });

  it('creates an explicitly automated opponent after the configured wait and plays only legal delayed moves', () => {
    const player: TestIdentity = { uid: 'human-c', name: 'Casey', avatarId: 'star' };
    expect(store.joinQueue(player, 'bestOf5')).toMatchObject({ status: 'queued' });

    jest.advanceTimersByTime(20_000);
    const result = store.getQueueStatus(player.uid);
    expect(result.status).toBe('matched');
    expect(result.match).toMatchObject({
      isBotMatch: true,
      series: { playerB: { isBot: true, id: expect.stringMatching(/^persona_/), avatarEmoji: expect.any(String), avatarColor: expect.any(String) } },
    });

    const match = result.match!;
    expect(store.makeMove(match.matchId, player.uid, 0).ok).toBe(true);
    jest.advanceTimersByTime(3500);
    const updated = store.getMatch(match.matchId, player.uid)!;
    expect(updated.board.filter(Boolean)).toHaveLength(2);
    expect(updated.board.every((cell, index) => cell === null || index === 0 || cell === 'O')).toBe(true);
  });

  it('cancels a queued search before it can assign an opponent', () => {
    const player: TestIdentity = { uid: 'human-d', name: 'Drew', avatarId: 'cat' };
    store.joinQueue(player, 'single');
    expect(store.leaveQueue(player.uid)).toBe(true);
    jest.advanceTimersByTime(20_000);
    expect(store.getQueueStatus(player.uid)).toEqual({ status: 'idle' });
  });

  it('keeps private room creation, invitation links, and joining intact', () => {
    const host: TestIdentity = { uid: 'friend-host', name: 'Host', avatarId: 'fox' };
    const guest: TestIdentity = { uid: 'friend-guest', name: 'Guest', avatarId: 'owl' };
    const room = store.createPrivateRoom(host, 'bestOf3');
    const joined = store.joinPrivateRoom(room.code, guest);

    expect(room).toMatchObject({ status: 'waiting', inviteLink: `tictactoe07://join/${room.code}` });
    expect(joined.ok).toBe(true);
    expect(joined.match).toMatchObject({
      source: 'friend',
      format: 'bestOf3',
      isBotMatch: false,
      series: { playerA: { id: host.uid }, playerB: { id: guest.uid } },
    });
  });

  it('handles Best of 1, 3, and 5 wins and draws in the multiplayer series engine', () => {
    const a: EnginePlayer = { id: 'series-a', name: 'Ari', avatarId: 'fox', mark: 'X' };
    const b: EnginePlayer = { id: 'series-b', name: 'Bea', avatarId: 'owl', mark: 'O' };
    const formats: Array<{ format: TestMatch['format']; expectedRounds: number }> = [
      { format: 'single', expectedRounds: 1 },
      { format: 'bestOf3', expectedRounds: 3 },
      { format: 'bestOf5', expectedRounds: 5 },
    ];

    for (const { format, expectedRounds } of formats) {
      let winSeries = createSeries(a, b, format);
      while (!winSeries.completed) {
        winSeries = recordRound(winSeries, winSeries.playerX.id === a.id ? 'win' : 'loss');
        if (!winSeries.completed) { winSeries = startNextRound(winSeries); }
      }
      expect(winSeries.winnerId).toBe(a.id);

      let drawnSeries = createSeries(a, b, format);
      while (!drawnSeries.completed) {
        drawnSeries = recordRound(drawnSeries, 'draw');
        if (!drawnSeries.completed) { drawnSeries = startNextRound(drawnSeries); }
      }
      expect(drawnSeries).toMatchObject({ status: 'draw', draws: expectedRounds, completedRounds: expectedRounds });
    }
  });

  it('defines 100 fictional profiles with unique identities, avatars, skill tiers, and strategies', () => {
    expect(OPPONENT_PERSONAS).toHaveLength(100);
    expect(new Set(OPPONENT_PERSONAS.map(persona => persona.id)).size).toBe(100);
    expect(new Set(OPPONENT_PERSONAS.map(persona => persona.username)).size).toBe(100);
    expect(new Set(OPPONENT_PERSONAS.map(persona => `${persona.avatarEmoji}:${persona.avatarColor}`)).size).toBe(100);
    expect(new Set(OPPONENT_PERSONAS.map(persona => persona.difficulty))).toEqual(
      new Set(['Beginner', 'Intermediate', 'Advanced', 'Expert', 'Master']),
    );
    expect(new Set(OPPONENT_PERSONAS.map(persona => JSON.stringify(persona.strategy))).size).toBe(100);
    expect(new Set(OPPONENT_PERSONAS.map(persona => `${persona.minDelayMs}:${persona.maxDelayMs}`)).size).toBe(100);
    expect(OPPONENT_PERSONAS.every(persona => persona.minDelayMs >= 1500 && persona.maxDelayMs <= 3500 && persona.minDelayMs <= persona.maxDelayMs)).toBe(true);
  });

  it('rotates away from the last ten opponents and persists each user history across restarts', () => {
    const firstStore = new OpponentHistoryStore(historyFile);
    const seen = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      const opponent = firstStore.select('rotation-user', () => 0);
      if (i < 10) { expect(seen.has(opponent.id)).toBe(false); }
      seen.add(opponent.id);
    }
    expect(seen.size).toBe(12);

    const restartedStore = new OpponentHistoryStore(historyFile);
    expect(restartedStore.get('rotation-user').recentOpponentIds).toHaveLength(10);
    const recent = new Set(restartedStore.get('rotation-user').recentOpponentIds);
    const next = restartedStore.select('rotation-user', () => 0);
    expect(recent.has(next.id)).toBe(false);
    expect(restartedStore.get('rotation-user').encounteredOpponentIds).toHaveLength(13);
    expect(restartedStore.get('another-user').recentOpponentIds).toEqual([]);

    const beforeResult = restartedStore.get('rotation-user').skillRating;
    restartedStore.recordResult('rotation-user', OPPONENT_PERSONAS[0], 'win');
    const afterRestart = new OpponentHistoryStore(historyFile).get('rotation-user');
    expect(afterRestart.matchesPlayed).toBe(1);
    expect(afterRestart.skillRating).toBeGreaterThan(beforeResult);
  });
});
