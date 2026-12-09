import { GamePlayer, MatchFormat, MatchResult, SeriesState } from '../../types/models';

export const winsRequired = (format: MatchFormat): number =>
  format === 'single' ? 1 : format === 'bestOf3' ? 2 : 3;

export const maxRounds = (format: MatchFormat): number =>
  format === 'single' ? 1 : format === 'bestOf3' ? 3 : 5;

export function resolveSeriesWinner(
  playerA: GamePlayer,
  playerB: GamePlayer,
  playerAWins: number,
  playerBWins: number,
  completedRounds: number,
  format: MatchFormat,
): { completed: boolean; status: 'playing' | 'won' | 'draw'; winnerId: string | null } {
  const required = winsRequired(format);
  const limit = maxRounds(format);

  if (playerAWins >= required) {
    return { completed: true, status: 'won', winnerId: playerA.id };
  }
  if (playerBWins >= required) {
    return { completed: true, status: 'won', winnerId: playerB.id };
  }

  if (format === 'single' || completedRounds >= limit) {
    if (playerAWins > playerBWins) {
      return { completed: true, status: 'won', winnerId: playerA.id };
    }
    if (playerBWins > playerAWins) {
      return { completed: true, status: 'won', winnerId: playerB.id };
    }
    return { completed: true, status: 'draw', winnerId: null };
  }

  return { completed: false, status: 'playing', winnerId: null };
}

export function createSeries(
  playerA: SeriesState['playerA'],
  playerB: SeriesState['playerB'],
  format: MatchFormat,
): SeriesState {
  const first = { ...playerA, mark: 'X' as const };
  const second = { ...playerB, mark: 'O' as const };
  return {
    format,
    round: 1,
    completedRounds: 0,
    maxRounds: maxRounds(format),
    playerAWins: 0,
    playerBWins: 0,
    draws: 0,
    winsToTake: winsRequired(format),
    completed: false,
    status: 'playing',
    winnerId: null,
    currentRoundWinnerId: null,
    winStreakPlayerId: null,
    winStreakCount: 0,
    playerA: first,
    playerB: second,
    playerX: first,
    playerO: second,
  };
}

export function recordRound(series: SeriesState, result: MatchResult): SeriesState {
  if (series.completed) {
    return series;
  }

  const currentRoundWinnerId =
    result === 'win'
      ? series.playerX.id
      : result === 'loss'
        ? series.playerO.id
        : null;

  const playerAWins =
    series.playerAWins + (currentRoundWinnerId === series.playerA.id ? 1 : 0);
  const playerBWins =
    series.playerBWins + (currentRoundWinnerId === series.playerB.id ? 1 : 0);
  const draws = series.draws + (result === 'draw' ? 1 : 0);
  const completedRounds = series.completedRounds + 1;

  // A drawn round breaks any consecutive win streak; a win extends or starts a streak.
  let winStreakPlayerId: string | null = null;
  let winStreakCount = 0;
  if (currentRoundWinnerId !== null) {
    if (series.winStreakPlayerId === currentRoundWinnerId) {
      winStreakPlayerId = currentRoundWinnerId;
      winStreakCount = series.winStreakCount + 1;
    } else {
      winStreakPlayerId = currentRoundWinnerId;
      winStreakCount = 1;
    }
  }

  const resolution = resolveSeriesWinner(
    series.playerA,
    series.playerB,
    playerAWins,
    playerBWins,
    completedRounds,
    series.format,
  );

  const next: SeriesState = {
    ...series,
    round: completedRounds,
    completedRounds,
    playerAWins,
    playerBWins,
    draws,
    completed: resolution.completed,
    status: resolution.status,
    winnerId: resolution.winnerId,
    currentRoundWinnerId,
    winStreakPlayerId,
    winStreakCount,
  };

  if (resolution.completed) {
    return next;
  }

  return {
    ...next,
    playerX: { ...series.playerO, mark: 'X' },
    playerO: { ...series.playerX, mark: 'O' },
  };
}

export function startNextRound(series: SeriesState): SeriesState {
  if (series.completed || series.completedRounds >= series.maxRounds) {
    return series;
  }
  return {
    ...series,
    round: series.completedRounds + 1,
    currentRoundWinnerId: null,
  };
}
