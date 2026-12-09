import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GOOGLE_WEB_CLIENT_ID } from '../config/auth';
import { useApp } from '../context/AppContext';
import { AppButton, Card, Label, Screen } from '../components/common/ui';
import { BrandHeader } from '../components/common/BrandHeader';
import { GAMING_COLORS } from '../theme/theme';
import { ThemeId } from '../types/models';

export function WelcomeScreen({ theme, onGuest }: { theme: ThemeId; onGuest: () => void }): React.JSX.Element {
  const { signInGoogle, signInDiscord, authError } = useApp();

  return (
    <Screen theme={theme}>
      <BrandHeader tagline="COMPETITIVE ARENA" />

      <View style={styles.heroWrap}>
        <Text style={styles.heroMarks}>
          <Text style={styles.heroX}>✕</Text>
          <Text style={styles.heroSpace}> </Text>
          <Text style={styles.heroO}>○</Text>
        </Text>
      </View>

      <Card theme={theme}>
        <Label theme={theme}>Play your way</Label>
        <Label theme={theme} muted>
          Pass & Play locally, challenge live opponents online, or invite a friend with a room code.
        </Label>
      </Card>

      <AppButton theme={theme} label="Continue as Guest" onPress={onGuest} />
      <AppButton theme={theme} label="Continue with Google" secondary onPress={() => { void signInGoogle(); }} />
      <AppButton theme={theme} label="Continue with Discord" secondary onPress={() => { void signInDiscord(); }} />

      <Label theme={theme} muted>
        {authError?.message ??
          (GOOGLE_WEB_CLIENT_ID
            ? 'Google, Discord & Guest sessions supported.'
            : 'Google sign-in needs OAuth client IDs and native platform setup.')}
      </Label>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  heroMarks: {
    fontSize: 72,
    fontWeight: '900',
  },
  heroX: {
    color: GAMING_COLORS.xRed,
  },
  heroSpace: {
    fontSize: 40,
  },
  heroO: {
    color: GAMING_COLORS.oBlue,
  },
});
