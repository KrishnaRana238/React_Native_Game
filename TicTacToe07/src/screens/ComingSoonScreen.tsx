import React from 'react';
import { Text } from 'react-native';
import { AppButton, BackHeader, Card, Label, Screen, Title } from '../components/common/ui';
import { ThemeId } from '../types/models';

export function ComingSoonScreen({ theme, title, onBack, onPractice }: { theme: ThemeId; title: string; onBack: () => void; onPractice?: () => void }): React.JSX.Element {
  return <Screen theme={theme}>
    <BackHeader theme={theme} title={title} onBack={onBack} />
    <Title theme={theme} subtitle="We’ll let you know when this mode is ready.">Coming soon</Title>
    <Card theme={theme}><Text style={{ fontSize: 56, textAlign: 'center' }}>🛠️</Text><Label theme={theme} muted>This Day 1 build is focused on offline play. No rooms, matches, or opponents are being simulated.</Label></Card>
    {onPractice ? <AppButton theme={theme} label="Practice offline vs AI" secondary onPress={onPractice} /> : null}
    <AppButton theme={theme} label="Back to Home" onPress={onBack} />
  </Screen>;
}
