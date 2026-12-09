import React from 'react';
import { Text } from 'react-native';
import { ACHIEVEMENTS } from '../features/achievements/service';
import { useApp } from '../context/AppContext';
import { AppButton, BackHeader, Card, Label, Screen, Title } from '../components/common/ui';
import { ThemeId } from '../types/models';
import { PALETTES } from '../theme/theme';

export function AchievementsScreen({ theme, onBack }: { theme: ThemeId; onBack: () => void }): React.JSX.Element {
  const { achievements } = useApp();
  const palette = PALETTES[theme];
  const progress = new Map(achievements.map(item => [item.id, item]));
  return <Screen theme={theme}>
    <BackHeader theme={theme} title="Achievements" onBack={onBack} />
    <Title theme={theme} subtitle="Milestones earned through completed matches.">Your achievements</Title>
    {ACHIEVEMENTS.map(definition => {
      const item = progress.get(definition.id);
      const amount = item?.progress ?? 0;
      return <Card key={definition.id} theme={theme}><Text style={{ fontSize: 24, color: item?.unlockedAt ? palette.x : palette.muted }}>{item?.unlockedAt ? '✦' : '◇'}</Text><Label theme={theme}>{definition.name}</Label><Label theme={theme} muted>{definition.description}</Label><Label theme={theme} muted>{item?.unlockedAt ? `Unlocked ${new Date(item.unlockedAt).toLocaleDateString()}` : `${amount} / ${definition.goal}`}</Label></Card>;
    })}
    <AppButton theme={theme} label="Back" onPress={onBack} />
  </Screen>;
}
