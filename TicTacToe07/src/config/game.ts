import { AvatarId, GameStatistics, GameSettings, CosmeticSelection } from '../types/models';

export const AVATARS: readonly { id: AvatarId; emoji: string; label: string }[] = [
  { id: 'comet', emoji: '☄️', label: 'Comet' },
  { id: 'fox', emoji: '🦊', label: 'Fox' },
  { id: 'owl', emoji: '🦉', label: 'Owl' },
  { id: 'cat', emoji: '🐱', label: 'Cat' },
  { id: 'robot', emoji: '🤖', label: 'Robot' },
  { id: 'star', emoji: '⭐', label: 'Star' },
];

export const INITIAL_STATISTICS: GameStatistics = {
  totalMatches: 0, wins: 0, losses: 0, draws: 0, winPercentage: 0,
  currentWinStreak: 0, bestWinStreak: 0, aiVictories: 0,
  offlineVictories: 0, bestOf3Victories: 0, bestOf5Victories: 0,
};

export const INITIAL_SETTINGS: GameSettings = {
  soundEnabled: false, hapticsEnabled: true, theme: 'midnight',
};

export const INITIAL_COSMETICS: CosmeticSelection = {
  theme: 'midnight', markStyle: 'classic', victoryEffect: 'confetti',
  unlockedIds: ['theme-midnight', 'mark-classic', 'effect-confetti'],
};
