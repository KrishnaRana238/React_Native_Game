import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { AppButton, Card, Label, Screen, avatarEmoji } from '../components/common/ui';
import { BrandHeader } from '../components/common/BrandHeader';
import { RouteName } from '../navigation/routes';
import { ThemeId } from '../types/models';
import { GAMING_COLORS, PALETTES } from '../theme/theme';

export function HomeScreen({
  theme,
  navigate,
}: {
  theme: ThemeId;
  navigate: (route: RouteName) => void;
}): React.JSX.Element {
  const { profile, statistics } = useApp();
  const palette = PALETTES[theme];

  const modes: { route: RouteName; icon: string; title: string; subtitle: string; accent: string }[] = [
    {
      route: 'passAndPlay',
      icon: '👥',
      title: 'PASS & PLAY',
      subtitle: 'Two players, one device',
      accent: GAMING_COLORS.xRed,
    },
    {
      route: 'online',
      icon: '🌐',
      title: 'PLAY ONLINE',
      subtitle: 'Real-time online matchmaking',
      accent: GAMING_COLORS.oBlue,
    },
    {
      route: 'friends',
      icon: '✉️',
      title: 'PLAY WITH FRIEND',
      subtitle: 'Private 4-digit room & invite link',
      accent: '#A855F7',
    },
  ];

  return (
    <Screen theme={theme}>
      <BrandHeader tagline="ARENA LOBBY" />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open player profile"
        onPress={() => navigate('profile')}>
        <Card theme={theme}>
          <View style={styles.row}>
            {profile?.photoUrl ? (
              <Image source={{ uri: profile.photoUrl }} style={styles.profilePhoto} />
            ) : (
              <Text style={styles.profileAvatar}>{avatarEmoji(profile?.avatarId ?? 'star')}</Text>
            )}
            <View style={styles.flex1}>
              <Label theme={theme}>{profile?.displayName ?? 'Player'}</Label>
              <Label theme={theme} muted>
                {statistics.wins} wins · {statistics.totalMatches} matches
              </Label>
            </View>
            <Text style={[styles.chevron, { color: palette.o }]}>›</Text>
          </View>
        </Card>
      </Pressable>

      {modes.map(mode => (
        <Pressable
          key={mode.route}
          accessibilityRole="button"
          accessibilityLabel={mode.title}
          onPress={() => navigate(mode.route)}>
          <Card theme={theme}>
            <View style={styles.row}>
              <View style={[styles.iconBadge, { borderColor: mode.accent }]}>
                <Text style={styles.modeIcon}>{mode.icon}</Text>
              </View>
              <View style={styles.flex1}>
                <Label theme={theme}>{mode.title}</Label>
                <Label theme={theme} muted>{mode.subtitle}</Label>
              </View>
              <Text style={[styles.chevronSmall, { color: mode.accent }]}>›</Text>
            </View>
          </Card>
        </Pressable>
      ))}

      <View style={styles.statsRow}>
        <View style={styles.flex1}>
          <AppButton theme={theme} label="Statistics" secondary onPress={() => navigate('statistics')} />
        </View>
        <View style={styles.flex1}>
          <AppButton theme={theme} label="Achievements" secondary onPress={() => navigate('achievements')} />
        </View>
      </View>

      <AppButton theme={theme} label="Settings & Themes" secondary onPress={() => navigate('settings')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flex1: {
    flex: 1,
  },
  profilePhoto: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  profileAvatar: {
    fontSize: 34,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeIcon: {
    fontSize: 22,
  },
  chevron: {
    fontSize: 26,
    fontWeight: '700',
  },
  chevronSmall: {
    fontSize: 24,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
