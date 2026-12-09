import React from 'react';
import { Text, View } from 'react-native';
import { THEMES } from '../features/progression/cosmetics';
import { useApp } from '../context/AppContext';
import { AppButton, BackHeader, Card, Label, Screen, Title } from '../components/common/ui';
import { ThemeId } from '../types/models';
import { PALETTES } from '../theme/theme';

export function SettingsScreen({ theme, onBack }: { theme: ThemeId; onBack: () => void }): React.JSX.Element {
  const { settings, cosmetics, updateSettings, selectTheme, selectMarkStyle, selectVictoryEffect } = useApp();
  const palette = PALETTES[theme];
  return <Screen theme={theme}>
    <BackHeader theme={theme} title="Settings" onBack={onBack} />
    <Title theme={theme} subtitle="Your preferences are stored on this device.">Game settings</Title>
    <Card theme={theme}><Label theme={theme}>Haptic feedback</Label><Label theme={theme} muted>Gentle taps for moves and match results.</Label><AppButton theme={theme} label={`Haptics ${settings.hapticsEnabled ? 'On' : 'Off'}`} secondary onPress={() => { void updateSettings({ hapticsEnabled: !settings.hapticsEnabled }); }} /></Card>
    <Card theme={theme}><Label theme={theme}>Sound</Label><Label theme={theme} muted>Sound cues are unavailable until audio assets are added.</Label><AppButton theme={theme} label="Sound unavailable" secondary disabled onPress={() => undefined} /></Card>
    <Label theme={theme}>Board themes</Label>
    {THEMES.map(item => { const unlocked = cosmetics.unlockedIds.includes(`theme-${item.id}`); return <Card key={item.id} theme={theme}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View style={{ flex: 1 }}><Label theme={theme}>{item.name}</Label><Label theme={theme} muted>{unlocked ? item.description : item.id === 'ocean' ? 'Unlock with First Victory.' : 'Unlock with Five Wins.'}</Label></View><Text style={{ color: item.id === theme ? palette.x : palette.muted }}>{item.id === theme ? '✓' : unlocked ? '○' : '🔒'}</Text></View>{unlocked ? <AppButton theme={theme} label={`Use ${item.name}`} secondary onPress={() => { void selectTheme(item.id); }} /> : null}</Card>; })}
    <Card theme={theme}><Label theme={theme}>Mark style</Label><Label theme={theme} muted>{cosmetics.markStyle === 'classic' ? 'Classic (owned)' : 'Rounded (unlocked with First Victory)'}</Label><AppButton theme={theme} label="Use classic marks" secondary onPress={() => { void selectMarkStyle('classic'); }} /><AppButton theme={theme} label="Use rounded marks" disabled={!cosmetics.unlockedIds.includes('mark-rounded')} secondary onPress={() => { void selectMarkStyle('rounded'); }} /></Card>
    <Card theme={theme}><Label theme={theme}>Win effect</Label><Label theme={theme} muted>{cosmetics.victoryEffect === 'confetti' ? 'Confetti (owned)' : 'Sparkle (unlocked with Five Wins)'}</Label><AppButton theme={theme} label="Use confetti" secondary onPress={() => { void selectVictoryEffect('confetti'); }} /><AppButton theme={theme} label="Use sparkle" disabled={!cosmetics.unlockedIds.includes('effect-sparkle')} secondary onPress={() => { void selectVictoryEffect('sparkle'); }} /></Card>
    <Label theme={theme} muted>Privacy: guest progress stays locally on this device. Shared results contain player names, scores, match format, and date only. Version 0.0.1</Label>
    <AppButton theme={theme} label="Back" onPress={onBack} />
  </Screen>;
}
