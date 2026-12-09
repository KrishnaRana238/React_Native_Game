import React from 'react';
import { View } from 'react-native';
import { AppButton, BackHeader, Card, Label, Screen, Title } from '../components/common/ui';
import { useApp } from '../context/AppContext';
import { ThemeId } from '../types/models';

export function StatisticsScreen({ theme, onBack }: { theme: ThemeId; onBack: () => void }): React.JSX.Element {
  const { statistics } = useApp();
  const rows: [string, number | string][] = [
    ['Matches', statistics.totalMatches], ['Wins', statistics.wins], ['Losses', statistics.losses], ['Draws', statistics.draws],
    ['Win percentage', `${statistics.winPercentage}%`], ['Current streak', statistics.currentWinStreak], ['Best streak', statistics.bestWinStreak],
    ['AI wins', statistics.aiVictories], ['Offline wins', statistics.offlineVictories], ['Best-of-3 wins', statistics.bestOf3Victories], ['Best-of-5 wins', statistics.bestOf5Victories],
  ];
  return <Screen theme={theme}>
    <BackHeader theme={theme} title="Statistics" onBack={onBack} />
    <Title theme={theme} subtitle="Only completed matches are counted.">Your record</Title>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{rows.map(([label, value]) => <View key={label} style={{ width: '47%' }}><Card theme={theme}><Label theme={theme} muted>{label}</Label><Label theme={theme}>{value}</Label></Card></View>)}</View>
    <AppButton theme={theme} label="Back" onPress={onBack} />
  </Screen>;
}
