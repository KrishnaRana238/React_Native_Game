import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, NativeModules, Share, StyleSheet, Text, View } from 'react-native';
import { Snackbar } from 'react-native-snackbar';
import { AppButton, BackHeader, Card, Field, Label, Screen, Title, avatarEmoji } from '../../components/common/ui';
import { BrandHeader, formatTagline } from '../../components/common/BrandHeader';
import { useApp } from '../../context/AppContext';
import { MultiplayerSocket, multiplayerApi } from '../../services/multiplayer/client';
import { GAMING_COLORS } from '../../theme/theme';
import {
  MatchFormat,
  MultiplayerMatchSnapshot,
  PrivateRoomSnapshot,
  ThemeId,
} from '../../types/models';
import { MultiplayerGameScreen } from '../game/MultiplayerGameScreen';

type FriendStep = 'menu' | 'createFormat' | 'waiting' | 'join';

const FORMATS: { id: MatchFormat; label: string; desc: string }[] = [
  { id: 'single', label: 'Best of 1', desc: 'Single decisive round' },
  { id: 'bestOf3', label: 'Best of 3', desc: 'First to 2 round wins' },
  { id: 'bestOf5', label: 'Best of 5', desc: 'First to 3 round wins' },
];

export function PlayWithFriendScreen({
  theme,
  initialInviteCode,
  onClearInviteCode,
  onHome,
}: {
  theme: ThemeId;
  initialInviteCode: string | null;
  onClearInviteCode: () => void;
  onHome: () => void;
}): React.JSX.Element {
  const { profile } = useApp();
  const [step, setStep] = useState<FriendStep>(initialInviteCode ? 'join' : 'menu');
  const [format, setFormat] = useState<MatchFormat>('bestOf3');
  const [room, setRoom] = useState<PrivateRoomSnapshot | null>(null);
  const [joinCode, setJoinCode] = useState(initialInviteCode ?? '');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeMatch, setActiveMatch] = useState<MultiplayerMatchSnapshot | null>(null);

  const pulseAnim = useRef(new Animated.Value(0)).current;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const autoJoinedCodeRef = useRef<string | null>(null);

  // Restore active friend match or waiting room if reconnecting
  useEffect(() => {
    if (initialInviteCode) { return; }
    let alive = true;
    const restore = async () => {
      if (!profile) { return; }
      try {
        const res = await multiplayerApi.getActiveState(profile);
        if (!alive) { return; }
        if (res.match && res.match.source === 'friend' && !res.match.series.completed) {
          setActiveMatch(res.match);
        } else if (res.room && res.room.status === 'waiting') {
          setRoom(res.room);
          setFormat(res.room.format);
          setStep('waiting');
        }
      } catch {
        // Ignore offline errors
      }
    };
    void restore();
    return () => { alive = false; };
  }, [profile, initialInviteCode]);

  const handleJoinRoom = useCallback(
    async (rawCode?: string) => {
      if (!profile || busy) { return; }
      const code = (rawCode ?? joinCode).replace(/\D/g, '').slice(0, 4);
      if (!/^\d{4}$/.test(code)) {
        setErrorMsg('Enter a valid 4-digit numeric room code.');
        return;
      }

      setErrorMsg('');
      setBusy(true);
      try {
        const res = await multiplayerApi.joinRoom(profile, code);
        onClearInviteCode();
        setActiveMatch(res.match);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to join room.');
      } finally {
        setBusy(false);
      }
    },
    [profile, busy, joinCode, onClearInviteCode],
  );

  // Handle incoming deep link code (prevent duplicate join attempts for same code)
  useEffect(() => {
    if (!initialInviteCode) { return; }
    setStep('join');
    setJoinCode(initialInviteCode);
    if (profile && autoJoinedCodeRef.current !== initialInviteCode) {
      autoJoinedCodeRef.current = initialInviteCode;
      void handleJoinRoom(initialInviteCode);
    }
  }, [initialInviteCode, profile, handleJoinRoom]);

  // Waiting pulse animation
  useEffect(() => {
    if (step !== 'waiting') {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 950, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 950, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [step, pulseAnim]);

  // WebSocket + poll while host is waiting for opponent
  useEffect(() => {
    if (step !== 'waiting' || !room || !profile) { return; }
    const socket = new MultiplayerSocket({
      getProfile: () => profileRef.current,
      onEvent: event => {
        if (event.type === 'room_matched' && event.room.code === room.code) {
          setRoom(event.room);
          setActiveMatch(event.match);
        } else if (event.type === 'room_updated' && event.room.code === room.code) {
          setRoom(event.room);
          if (event.room.status === 'expired') {
            setErrorMsg('Room expired. Create a new room to continue.');
            setStep('menu');
          }
        }
      },
    });
    socket.connect();

    const poll = setInterval(() => {
      void (async () => {
        try {
          const active = await multiplayerApi.getActiveState(profileRef.current);
          if (active.match && active.match.roomCode === room.code) {
            setActiveMatch(active.match);
          }
        } catch {
          // Ignore transient poll errors
        }
      })();
    }, 2000);

    return () => {
      clearInterval(poll);
      socket.disconnect();
    };
  }, [step, room, profile]);

  const handleCreateRoom = useCallback(async () => {
    if (!profile || busy) { return; }
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await multiplayerApi.createRoom(profile, format);
      setRoom(res.room);
      setStep('waiting');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setBusy(false);
    }
  }, [profile, busy, format]);

  const handleCancelRoom = useCallback(async () => {
    if (room) {
      try {
        await multiplayerApi.cancelRoom(profile, room.code);
      } catch {
        // Ignore if already expired
      }
    }
    setRoom(null);
    setStep('menu');
  }, [profile, room]);

  const copyCode = useCallback(() => {
    if (!room) { return; }
    const clipboard = NativeModules.AppClipboard as { setString?: (s: string) => void } | undefined;
    if (clipboard?.setString) {
      clipboard.setString(room.code);
      Snackbar.show({
        text: `Room code ${room.code} copied!`,
        duration: Snackbar.LENGTH_SHORT,
        backgroundColor: '#16213e',
        textColor: '#FFFFFF',
      });
    } else {
      void Share.share({ message: room.code });
    }
  }, [room]);

  const shareInvite = useCallback(async () => {
    if (!room) { return; }
    await Share.share({
      title: 'TicTacToe07 Room Invite',
      message: `Join my TicTacToe07 match (${formatTagline(room.format)})!\nRoom Code: ${room.code}\nInvite Link: ${room.inviteLink}`,
    });
  }, [room]);

  if (activeMatch) {
    return (
      <MultiplayerGameScreen
        initialMatch={activeMatch}
        theme={theme}
        onMenu={() => {
          setActiveMatch(null);
          setRoom(null);
          onHome();
        }}
      />
    );
  }

  const pulseOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });

  if (step === 'menu') {
    return (
      <Screen theme={theme}>
        <BackHeader theme={theme} title="Play With Friend" onBack={onHome} />
        <BrandHeader tagline="PRIVATE MULTIPLAYER" compact />
        <Title theme={theme} subtitle="Host a private room or join with a 4-digit code.">
          Friend Match
        </Title>

        <Card theme={theme}>
          <Label theme={theme}>Create a Private Room</Label>
          <Label theme={theme} muted>
            Pick Best of 1, 3, or 5 and share a 4-digit code or invite link.
          </Label>
          <AppButton theme={theme} label="New Game" onPress={() => { setErrorMsg(''); setStep('createFormat'); }} />
        </Card>

        <Card theme={theme}>
          <Label theme={theme}>Have a Room Code?</Label>
          <Label theme={theme} muted>
            Enter your friend's 4-digit code or tap their invite link.
          </Label>
          <AppButton theme={theme} label="Join Game" secondary onPress={() => { setErrorMsg(''); setStep('join'); }} />
        </Card>
      </Screen>
    );
  }

  if (step === 'createFormat') {
    return (
      <Screen theme={theme}>
        <BackHeader theme={theme} title="New Game" onBack={() => setStep('menu')} />
        <BrandHeader tagline={formatTagline(format)} compact />
        <Title theme={theme} subtitle="Choose the match series format before creating your room.">
          Select Format
        </Title>

        {FORMATS.map(item => (
          <Card key={item.id} theme={theme}>
            <View style={styles.formatChoiceRow}>
              <View style={styles.formatChoiceText}>
                <Label theme={theme}>{item.label}</Label>
                <Label theme={theme} muted>{item.desc}</Label>
              </View>
              <AppButton
                theme={theme}
                label={format === item.id ? 'Selected ✓' : 'Select'}
                secondary={format !== item.id}
                onPress={() => setFormat(item.id)}
              />
            </View>
          </Card>
        ))}

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <AppButton
          theme={theme}
          label={busy ? 'Creating Room...' : 'Create Private Room'}
          disabled={busy}
          onPress={() => { void handleCreateRoom(); }}
        />
      </Screen>
    );
  }

  if (step === 'waiting' && room) {
    return (
      <Screen theme={theme}>
        <BackHeader theme={theme} title="Private Lobby" onBack={() => { void handleCancelRoom(); }} />
        <BrandHeader tagline={formatTagline(room.format)} compact />

        <Card theme={theme}>
          <Text style={styles.roomLabel}>ROOM CODE</Text>
          <Text style={styles.roomCode}>{room.code}</Text>
          <Text style={styles.inviteLinkText} numberOfLines={1}>
            {room.inviteLink}
          </Text>

          <Animated.View style={[styles.waitingPill, { opacity: pulseOpacity }]}>
            <View style={styles.waitingDot} />
            <Text style={styles.waitingText}>Waiting for opponent...</Text>
          </Animated.View>
        </Card>

        <Card theme={theme}>
          <View style={styles.hostRow}>
            {room.host.photoUrl ? (
              <Image source={{ uri: room.host.photoUrl }} style={styles.hostAvatarImg} />
            ) : (
              <Text style={styles.hostAvatarEmoji}>{avatarEmoji(room.host.avatarId)}</Text>
            )}
            <View style={styles.hostInfo}>
              <Label theme={theme}>{room.host.name}</Label>
              <Label theme={theme} muted>Host · Plays ✕ first</Label>
            </View>
          </View>
        </Card>

        <View style={styles.actionRow}>
          <View style={styles.actionBtn}>
            <AppButton theme={theme} label="Copy Code" secondary onPress={copyCode} />
          </View>
          <View style={styles.actionBtn}>
            <AppButton theme={theme} label="Share Invite" onPress={() => { void shareInvite(); }} />
          </View>
        </View>

        <AppButton theme={theme} label="Cancel Room" secondary onPress={() => { void handleCancelRoom(); }} />
      </Screen>
    );
  }

  return (
    <Screen theme={theme}>
      <BackHeader
        theme={theme}
        title="Join Game"
        onBack={() => {
          onClearInviteCode();
          setErrorMsg('');
          setStep('menu');
        }}
      />
      <BrandHeader tagline="ENTER ROOM CODE" compact />
      <Title theme={theme} subtitle="Enter the 4-digit numeric code shared by your friend.">
        Join Private Room
      </Title>

      <Card theme={theme}>
        <Label theme={theme}>4-Digit Room Code</Label>
        <Field
          theme={theme}
          value={joinCode}
          onChangeText={val => {
            setJoinCode(val.replace(/\D/g, '').slice(0, 4));
            setErrorMsg('');
          }}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="0000"
          style={styles.codeInput}
          accessibilityLabel="Room code input"
        />
      </Card>

      {errorMsg ? <Text accessibilityRole="alert" style={styles.errorText}>{errorMsg}</Text> : null}

      <AppButton
        theme={theme}
        label={busy ? 'Joining...' : 'Join Game'}
        disabled={busy || joinCode.length !== 4}
        onPress={() => { void handleJoinRoom(); }}
      />
      <AppButton
        theme={theme}
        label="Back"
        secondary
        onPress={() => {
          onClearInviteCode();
          setErrorMsg('');
          setStep('menu');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  formatChoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  formatChoiceText: {
    flex: 1,
  },
  roomLabel: {
    color: 'rgba(255,255,255,0.48)',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
  },
  roomCode: {
    color: GAMING_COLORS.oBlue,
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: 10,
    textAlign: 'center',
    marginVertical: 4,
  },
  inviteLinkText: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  waitingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 99,
    alignSelf: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  waitingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: GAMING_COLORS.oBlue,
  },
  waitingText: {
    color: GAMING_COLORS.oBlue,
    fontSize: 12,
    fontWeight: '800',
  },
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hostAvatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  hostAvatarEmoji: {
    fontSize: 34,
  },
  hostInfo: {
    flex: 1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
  },
  codeInput: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 10,
    textAlign: 'center',
  },
  errorText: {
    color: GAMING_COLORS.xRed,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});
