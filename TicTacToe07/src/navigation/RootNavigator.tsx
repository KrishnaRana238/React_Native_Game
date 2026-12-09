import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { AchievementsScreen } from '../screens/AchievementsScreen';
import { GuestSetupScreen } from '../screens/GuestSetupScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { PassAndPlayScreen } from '../screens/PassAndPlayScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { StatisticsScreen } from '../screens/StatisticsScreen';
import { WelcomeScreen } from '../screens/WelcomeScreen';
import { PlayWithFriendScreen } from '../screens/friends/PlayWithFriendScreen';
import { PlayOnlineScreen } from '../screens/online/PlayOnlineScreen';
import { parseRoomInviteLink } from './deepLinks';
import { RouteName } from './routes';
import { PALETTES } from '../theme/theme';

export function RootNavigator(): React.JSX.Element {
  const { ready, profile, settings, signOut } = useApp();
  const [route, setRoute] = useState<RouteName>('welcome');
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const lastHandledUrl = useRef<string | null>(null);

  useEffect(() => {
    if (!ready) { return; }
    if (!profile) {
      setRoute('welcome');
    } else if (inviteCode) {
      setRoute('friends');
    } else {
      setRoute(prev => (prev === 'welcome' || prev === 'guest' ? 'home' : prev));
    }
  }, [ready, profile, inviteCode]);

  // Listen for cold-start and warm-start room invitation deep links (tictactoe07://join/5824)
  useEffect(() => {
    const handleIncomingUrl = (url: string | null | undefined) => {
      if (!url || url === lastHandledUrl.current) { return; }
      const code = parseRoomInviteLink(url);
      if (!code) { return; }
      lastHandledUrl.current = url;
      setInviteCode(code);
      if (profile) {
        setRoute('friends');
      }
    };

    void Linking.getInitialURL().then(handleIncomingUrl).catch(() => undefined);
    const sub = Linking.addEventListener('url', event => handleIncomingUrl(event.url));
    return () => sub.remove();
  }, [profile]);

  const theme = settings.theme;
  if (!ready) {
    return (
      <View style={[styles.loader, { backgroundColor: PALETTES[theme].background }]}>
        <ActivityIndicator color={PALETTES[theme].o} size="large" />
      </View>
    );
  }

  switch (route) {
    case 'welcome':
      return <WelcomeScreen theme={theme} onGuest={() => setRoute('guest')} />;
    case 'guest':
      return <GuestSetupScreen theme={theme} onBack={() => setRoute('welcome')} />;
    case 'home':
      return <HomeScreen theme={theme} navigate={setRoute} />;
    case 'passAndPlay':
      return <PassAndPlayScreen theme={theme} onHome={() => setRoute('home')} />;
    case 'online':
      return <PlayOnlineScreen theme={theme} onHome={() => setRoute('home')} />;
    case 'friends':
      return (
        <PlayWithFriendScreen
          theme={theme}
          initialInviteCode={inviteCode}
          onClearInviteCode={() => {
            setInviteCode(null);
            lastHandledUrl.current = null;
          }}
          onHome={() => {
            setInviteCode(null);
            lastHandledUrl.current = null;
            setRoute('home');
          }}
        />
      );
    case 'profile':
      return (
        <ProfileScreen
          theme={theme}
          onBack={() => setRoute('home')}
          onSignOut={() => {
            void signOut();
          }}
        />
      );
    case 'statistics':
      return <StatisticsScreen theme={theme} onBack={() => setRoute('home')} />;
    case 'achievements':
      return <AchievementsScreen theme={theme} onBack={() => setRoute('home')} />;
    case 'settings':
      return <SettingsScreen theme={theme} onBack={() => setRoute('home')} />;
  }
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
