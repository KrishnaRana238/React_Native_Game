import { AchievementDefinition, AchievementProgress, GameStatistics, MatchCompletion } from '../../types/models';

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { id: 'first-win', name: 'First Victory', description: 'Win your first match.', goal: 1, stat: 'wins' },
  { id: 'first-draw', name: 'First Draw', description: 'Finish your first drawn match.', goal: 1, stat: 'draws' },
  { id: 'five-wins', name: 'Five Wins', description: 'Win five completed matches.', goal: 5, stat: 'wins' },
  { id: 'ten-matches', name: 'Ten Matches', description: 'Play ten completed matches.', goal: 10, stat: 'totalMatches' },
  { id: 'ai-challenger', name: 'AI Challenger', description: 'Win a match against the AI.', goal: 1, stat: 'aiVictories' },
  { id: 'expert-defeater', name: 'Expert Defeater', description: 'Defeat an Expert AI.', goal: 1, stat: 'expertWins' },
  { id: 'comeback', name: 'Comeback Player', description: 'Win a series after trailing.', goal: 1, stat: 'comebackWins' },
  { id: 'series-three', name: 'Best-of-3 Champion', description: 'Win a best-of-3 series.', goal: 1, stat: 'bestOf3Victories' },
  { id: 'series-five', name: 'Best-of-5 Champion', description: 'Win a best-of-5 series.', goal: 1, stat: 'bestOf5Victories' },
];

export type AchievementCounters = { expertWins: number; comebackWins: number };

export function updateAchievements(
  stats: GameStatistics,
  counters: AchievementCounters,
  previous: readonly AchievementProgress[],
  completion: MatchCompletion,
  now = new Date().toISOString(),
): AchievementProgress[] {
  const byId = new Map(previous.map(item => [item.id, item]));
  return ACHIEVEMENTS.map(definition => {
    const old = byId.get(definition.id);
    let value = definition.stat === 'expertWins' ? counters.expertWins : definition.stat === 'comebackWins' ? counters.comebackWins : stats[definition.stat];
    if (definition.stat === 'expertWins' && completion.result === 'win' && completion.mode === 'ai' && completion.aiDifficulty === 'Expert') { value += 1; }
    if (definition.stat === 'comebackWins' && completion.result === 'win' && completion.comeback) { value += 1; }
    const unlockedAt = old?.unlockedAt ?? (value >= definition.goal ? now : null);
    return { ...definition, progress: Math.min(value, definition.goal), unlockedAt };
  });
}
