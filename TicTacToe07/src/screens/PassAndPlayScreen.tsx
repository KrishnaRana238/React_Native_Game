import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { GameSessionScreen } from './game/GameSessionScreen';
import { AppButton, AvatarPicker, BackHeader, Card, Field, Label, Screen, Title } from '../components/common/ui';
import { AvatarId, GameSessionConfig, MatchFormat, ThemeId } from '../types/models';
import { PALETTES } from '../theme/theme';
import { storage } from '../services/storage/storage';

const lastNamesKey = (profileId: string | undefined) => `tictac:last-pass-play:${profileId ?? 'local'}`;
interface LastNames { playerA: string; playerB: string; }

const formats: { id: MatchFormat; title: string }[] = [
  { id: 'single', title: 'Best of 1' },
  { id: 'bestOf3', title: 'Best of 3' },
  { id: 'bestOf5', title: 'Best of 5' },
];

export function PassAndPlayScreen({ theme, onHome }: { theme: ThemeId; onHome: () => void }): React.JSX.Element {
  const { profile } = useApp();
  const [config, setConfig] = useState<GameSessionConfig | null>(null);
  const [nameX, setNameX] = useState('');
  const [nameO, setNameO] = useState('');
  const [suggestedO, setSuggestedO] = useState<string>('');
  const [nameError, setNameError] = useState('');
  const [avatarX, setAvatarX] = useState<AvatarId>(profile?.avatarId ?? 'comet');
  const [avatarO, setAvatarO] = useState<AvatarId>('owl');
  const [format, setFormat] = useState<MatchFormat>('single');
  const palette = PALETTES[theme];

  const suggestedX = profile?.displayName?.trim() || '';

  useEffect(() => {
    let active = true;
    const loadSavedSuggestions = async () => {
      const saved = await storage.read<LastNames | null>(lastNamesKey(profile?.id), null);
      if (!active) { return; }
      const friendSuggestion = saved?.playerB?.trim() || '';
      if (friendSuggestion && friendSuggestion.toLowerCase() !== suggestedX.toLowerCase()) {
        setSuggestedO(friendSuggestion);
      }
    };
    void loadSavedSuggestions();
    return () => { active = false; };
  }, [profile?.id, suggestedX]);

  if (config) {
    return (
      <GameSessionScreen
        config={config}
        theme={theme}
        onMenu={onHome}
        onNewMatch={() => setConfig(null)}
      />
    );
  }

  return (
    <Screen theme={theme}>
      <BackHeader theme={theme} title="Pass & Play" onBack={onHome} />
      <Title theme={theme} subtitle="BEST OF 1 · 3 · 5">Local Two Player</Title>

      <Card theme={theme}>
        <Label theme={theme}>Player 1 · X</Label>
        <Field
          theme={theme}
          value={nameX}
          onChangeText={value => {
            setNameX(value);
            setNameError('');
          }}
          maxLength={18}
          placeholder="Enter player name"
          accessibilityLabel="Player 1 name"
        />
        {suggestedX ? (
          <View style={styles.suggestionRow}>
            <Text style={[styles.suggestionText, { color: palette.muted }]}>
              Suggested name: {suggestedX}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Use Suggested Name for Player 1"
              onPress={() => {
                setNameX(suggestedX);
                setNameError('');
              }}
              style={[styles.suggestionChip, { borderColor: palette.x, backgroundColor: palette.card }]}>
              <Text style={[styles.suggestionChipText, { color: palette.x }]}>Use Suggested Name</Text>
            </Pressable>
          </View>
        ) : null}
        <AvatarPicker theme={theme} selected={avatarX} onSelect={setAvatarX} />
      </Card>

      <Card theme={theme}>
        <Label theme={theme}>Player 2 · O</Label>
        <Field
          theme={theme}
          value={nameO}
          onChangeText={value => {
            setNameO(value);
            setNameError('');
          }}
          maxLength={18}
          placeholder="Enter player name"
          accessibilityLabel="Player 2 name"
        />
        {suggestedO ? (
          <View style={styles.suggestionRow}>
            <Text style={[styles.suggestionText, { color: palette.muted }]}>
              Suggested name: {suggestedO}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Use Suggested Name for Player 2"
              onPress={() => {
                setNameO(suggestedO);
                setNameError('');
              }}
              style={[styles.suggestionChip, { borderColor: palette.o, backgroundColor: palette.card }]}>
              <Text style={[styles.suggestionChipText, { color: palette.o }]}>Use Suggested Name</Text>
            </Pressable>
          </View>
        ) : null}
        <AvatarPicker theme={theme} selected={avatarO} onSelect={setAvatarO} />
      </Card>

      <Label theme={theme}>Match format</Label>
      <View style={styles.formatRow}>
        {formats.map(item => (
          <View key={item.id} style={styles.formatOption}>
            <AppButton
              theme={theme}
              label={item.title}
              secondary={format !== item.id}
              onPress={() => setFormat(item.id)}
            />
          </View>
        ))}
      </View>

      <AppButton
        theme={theme}
        label="Start match"
        onPress={() => {
          const x = nameX.trim();
          const o = nameO.trim();
          if (!x || !o) {
            setNameError('Enter both player names to start.');
            return;
          }
          if (x.toLocaleLowerCase() === o.toLocaleLowerCase()) {
            setNameError('Choose different names for each player.');
            return;
          }
          setNameX(x);
          setNameO(o);
          void storage.write<LastNames>(lastNamesKey(profile?.id), { playerA: x, playerB: o }).catch(() => undefined);
          setConfig({
            mode: 'passAndPlay',
            format,
            playerX: { id: `pass-a:${profile?.id ?? 'local'}`, name: x, avatarId: avatarX, mark: 'X' },
            playerO: { id: `pass-b:${profile?.id ?? 'local'}`, name: o, avatarId: avatarO, mark: 'O' },
          });
        }}
      />

      {nameError ? (
        <Text accessibilityRole="alert" style={[styles.errorText, { color: palette.o }]}>
          {nameError}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  suggestionChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  suggestionChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  formatRow: {
    flexDirection: 'row',
    gap: 8,
  },
  formatOption: {
    flex: 1,
  },
  errorText: {
    textAlign: 'center',
    fontWeight: '700',
  },
});
