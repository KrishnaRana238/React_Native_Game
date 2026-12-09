import { AchievementProgress, CosmeticSelection, ThemeId } from '../../types/models';
import { INITIAL_COSMETICS } from '../../config/game';

export const THEMES: readonly { id: ThemeId; name: string; description: string }[] = [
  { id: 'midnight', name: 'Midnight', description: 'The classic Tic-Tac-Toe palette.' },
  { id: 'ocean', name: 'Ocean', description: 'A cool blue board, unlocked with First Victory.' },
  { id: 'orchid', name: 'Orchid', description: 'A vivid violet board, unlocked with Five Wins.' },
];

export function unlockCosmetics(selection: CosmeticSelection, achievements: readonly AchievementProgress[]): CosmeticSelection {
  const ids = new Set(selection.unlockedIds);
  if (achievements.find(item => item.id === 'first-win')?.unlockedAt) { ids.add('theme-ocean'); ids.add('mark-rounded'); }
  if (achievements.find(item => item.id === 'five-wins')?.unlockedAt) { ids.add('theme-orchid'); ids.add('effect-sparkle'); }
  return { ...selection, unlockedIds: [...ids] };
}

export const defaultCosmetics = (): CosmeticSelection => ({ ...INITIAL_COSMETICS, unlockedIds: [...INITIAL_COSMETICS.unlockedIds] });
