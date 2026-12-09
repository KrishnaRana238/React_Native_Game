import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { AppButton, BackHeader, Card, Label, Screen, Title, avatarEmoji } from '../../components/common/ui';
import { useApp } from '../../context/AppContext';
import { MultiplayerSocket, multiplayerApi } from '../../services/multiplayer/client';
import { getMatchmakingStatus } from '../../features/multiplayer/matchmakingStatus';
import { GAMING_COLORS } from '../../theme/theme';
import { MatchFormat, MultiplayerMatchSnapshot, ThemeId } from '../../types/models';
import { MultiplayerGameScreen } from '../game/MultiplayerGameScreen';

const FORMATS: { id: MatchFormat; label: string }[] = [
  { id: 'single', label: 'Best of 1' },
  { id: 'bestOf3', label: 'Best of 3' },
  { id: 'bestOf5', label: 'Best of 5' },
];

export function PlayOnlineScreen({
  theme,
  onHome,
}: {
  theme: ThemeId;
  onHome: () => void;
}): React.JSX.Element {
  const { profile } = useApp();
  const [format, setFormat] = useState<MatchFormat>('bestOf3');
  const [searching, setSearching] = useState(false);
  const [searchElapsed, setSearchElapsed] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeMatch, setActiveMatch] = useState<MultiplayerMatchSnapshot | null>(null);

  const pulseAnim = useRef(new Animated.Value(0)).current;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const socketRef = useRef<MultiplayerSocket | null>(null);

  // Check if user already has an active online match for seamless reconnection
  useEffect(() => {
    let alive = true;
    const checkActive = async () => {
      if (!profile) { return; }
      try {
        const res = await multiplayerApi.getActiveState(profile);
        if (alive && res.match && res.match.source === 'online' && !res.match.series.completed) {
          setActiveMatch(res.match);
        }
      } catch {
        // Ignore if offline on mount
      }
    };
    void checkActive();
    return () => { alive = false; };
  }, [profile]);

  // Searching pulse animation
  useEffect(() => {
    if (!searching) {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [searching, pulseAnim]);

  // Elapsed search time drives user-facing progress copy only. The server owns
  // matchmaking and fallback timing; no internal fallback timer is shown.
  useEffect(() => {
    if (!searching) { return; }

    const searchStartedAt = Date.now();
    const progress = setInterval(() => {
      setSearchElapsed(Math.floor((Date.now() - searchStartedAt) / 1000));
    }, 1000);

    const statusPoll = setInterval(() => {
      void (async () => {
        try {
          const res = await multiplayerApi.getMatchmakingStatus(profileRef.current);
          if (res.status === 'matched' && res.match) {
            setSearching(false);
            setActiveMatch(res.match);
          }
        } catch {
          // Ignore transient network errors
        }
      })();
    }, 1200);

    return () => {
      clearInterval(progress);
      clearInterval(statusPoll);
    };
  }, [searching]);

  // WebSocket subscription while searching
  useEffect(() => {
    if (!searching || !profile) { return; }
    const socket = new MultiplayerSocket({
      getProfile: () => profileRef.current,
      onEvent: event => {
        if (event.type === 'matchmaking_matched' || event.type === 'match_state') {
          setSearching(false);
          setActiveMatch(event.match);
        }
      },
    });
    socketRef.current = socket;
    socket.connect();

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [searching, profile]);

  const startSearching = useCallback(async () => {
    if (!profile) {
      setErrorMsg('Please sign in first.');
      return;
    }
    setErrorMsg('');
    setSearchElapsed(0);
    setSearching(true);

    try {
      const res = await multiplayerApi.joinMatchmaking(profile, format);
      if (res.status === 'matched' && res.match) {
        setSearching(false);
        setActiveMatch(res.match);
      }
    } catch (err) {
      setSearching(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect to matchmaking server.');
    }
  }, [profile, format]);

  const cancelSearching = useCallback(async () => {
    setSearching(false);
    try {
      await multiplayerApi.leaveMatchmaking(profile);
    } catch {
      // Ignore cancel errors
    }
  }, [profile]);

  if (activeMatch) {
    return (
      <MultiplayerGameScreen
        initialMatch={activeMatch}
        theme={theme}
        onMenu={() => {
          setActiveMatch(null);
          onHome();
        }}
      />
    );
  }

  const ringScale = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] });
  const ringOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0] });

  return (
    <Screen theme={theme}>
      <BackHeader
        theme={theme}
        title="PLAY ONLINE"
        onBack={() => {
          if (searching) { void cancelSearching(); }
          onHome();
        }}
      />

      <Title
        theme={theme}
        subtitle={searching ? getMatchmakingStatus(searchElapsed) : 'REAL-TIME MATCHMAKING'}>
        {searching ? 'SEARCHING FOR AN ONLINE OPPONENT...' : 'PLAY ONLINE'}
      </Title>

      {!searching ? (
        <>
          <Card theme={theme}>
            <View style={styles.profileRow}>
              {profile?.photoUrl ? (
                <Image source={{ uri: profile.photoUrl }} style={styles.avatarImg} />
              ) : (
                <Text style={styles.avatarEmoji}>{avatarEmoji(profile?.avatarId ?? 'star')}</Text>
              )}
              <View style={styles.profileInfo}>
                <Label theme={theme}>{profile?.displayName ?? 'Player'}</Label>
                <Label theme={theme} muted>
                  {profile?.username ? `@${profile.username}` : 'Player profile'} · {profile?.provider.toUpperCase() ?? 'GUEST'}
                </Label>
                <View style={styles.onlineRow}>
                  <View style={styles.readyDot} />
                  <Text style={styles.readyText}>READY TO MATCH</Text>
                </View>
              </View>
            </View>
          </Card>

          <Label theme={theme}>Select format</Label>
          <View style={styles.formatRow}>
            {FORMATS.map(item => (
              <View key={item.id} style={styles.formatBtn}>
                <AppButton
                  theme={theme}
                  label={item.label}
                  secondary={format !== item.id}
                  onPress={() => setFormat(item.id)}
                />
              </View>
            ))}
          </View>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <AppButton theme={theme} label="Find Match" onPress={() => { void startSearching(); }} />
        </>
      ) : (
        <>
          <View style={styles.vsSplit}>
            {/* Left Side: Current User */}
            <View style={[styles.sideCard, styles.leftSide]}>
              {profile?.photoUrl ? (
                <Image source={{ uri: profile.photoUrl }} style={styles.sideAvatarImg} />
              ) : (
                <Text style={styles.sideAvatar}>{avatarEmoji(profile?.avatarId ?? 'star')}</Text>
              )}
              <Text style={styles.sideName} numberOfLines={1}>
                {profile?.displayName ?? 'You'}
              </Text>
              <Text style={styles.sideProfile} numberOfLines={1}>
                {profile?.username ? `@${profile.username}` : 'Player profile'} · {profile?.provider.toUpperCase() ?? 'GUEST'}
              </Text>
              <View style={styles.onlineRow}>
                <View style={styles.onlineDot} />
                <Text style={styles.readyText}>ONLINE</Text>
              </View>
            </View>

            <Text style={styles.vsBadge}>VS</Text>

            {/* Right Side: Searching Opponent */}
            <View style={[styles.sideCard, styles.rightSide]}>
              <View style={styles.searchCircleWrap}>
                <Animated.View
                  style={[
                    styles.searchRing,
                    { opacity: ringOpacity, transform: [{ scale: ringScale }] },
                  ]}
                />
                <View style={styles.searchCore}>
                  <Text style={styles.searchIcon}>?</Text>
                </View>
              </View>
              <Text style={styles.searchingTitle}>Opponent</Text>
              <Text style={styles.searchHint}>Looking for players</Text>
            </View>
          </View>

          <AppButton
            theme={theme}
            label="Cancel Search"
            secondary
            onPress={() => { void cancelSearching(); }}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  avatarEmoji: {
    fontSize: 36,
  },
  profileInfo: {
    flex: 1,
    gap: 3,
  },
  onlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: GAMING_COLORS.neonGreen,
  },
  readyText: {
    color: GAMING_COLORS.neonGreen,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  readyDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: GAMING_COLORS.neonGreen,
  },
  formatRow: {
    flexDirection: 'row',
    gap: 8,
  },
  formatBtn: {
    flex: 1,
  },
  errorText: {
    color: GAMING_COLORS.xRed,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  vsSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 10,
  },
  sideCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1.5,
    backgroundColor: GAMING_COLORS.glassBg,
    paddingVertical: 20,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 8,
    minHeight: 158,
    justifyContent: 'center',
  },
  leftSide: {
    borderColor: 'rgba(255, 59, 92, 0.45)',
  },
  rightSide: {
    borderColor: 'rgba(56, 189, 248, 0.45)',
  },
  sideAvatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  sideAvatar: {
    fontSize: 40,
  },
  sideName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  sideProfile: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  vsBadge: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  searchCircleWrap: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRing: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: GAMING_COLORS.oBlue,
  },
  searchCore: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1.5,
    borderColor: GAMING_COLORS.oBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchIcon: {
    color: GAMING_COLORS.oBlue,
    fontSize: 20,
    fontWeight: '900',
  },
  searchingTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  searchHint: {
    color: GAMING_COLORS.oBlue,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
