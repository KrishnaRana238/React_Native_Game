import { GameStatistics, MatchCompletion } from '../../types/models';
import { INITIAL_STATISTICS } from '../../config/game';

export function recordCompletedMatch(current: GameStatistics, completion: MatchCompletion): GameStatistics {
  if (completion.result === 'draw') {
    const totalMatches = current.totalMatches + 1;
    return { ...current, totalMatches, draws: current.draws + 1, currentWinStreak: 0, winPercentage: Math.round((current.wins / totalMatches) * 100) };
  }
  const win = completion.result === 'win';
  const wins = current.wins + (win ? 1 : 0);
  const losses = current.losses + (win ? 0 : 1);
  const aiVictories = current.aiVictories + (win && completion.mode === 'ai' ? 1 : 0);
  const offlineVictories = current.offlineVictories + (win && (completion.mode === 'ai' || completion.mode === 'passAndPlay') ? 1 : 0);
  const bestOf3Victories = current.bestOf3Victories + (win && completion.format === 'bestOf3' ? 1 : 0);
  const bestOf5Victories = current.bestOf5Victories + (win && completion.format === 'bestOf5' ? 1 : 0);
  const currentWinStreak = win ? current.currentWinStreak + 1 : 0;
  const totalMatches = current.totalMatches + 1;
  return {
    ...current, totalMatches, wins, losses, aiVictories, offlineVictories,
    bestOf3Victories, bestOf5Victories, currentWinStreak,
    bestWinStreak: Math.max(current.bestWinStreak, currentWinStreak),
    winPercentage: Math.round((wins / totalMatches) * 100),
  };
}

export function emptyStatistics(): GameStatistics {
  return { ...INITIAL_STATISTICS };
}
