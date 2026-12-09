import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { GAMING_COLORS } from '../../theme/theme';
import { PlayerMark } from '../../types/models';

export const TurnBar = React.memo(function TurnBarView({
  turn,
  label,
  streakCount,
  isGameOver,
}: {
  turn: PlayerMark;
  label: string;
  streakCount: number;
  isGameOver: boolean;
}): React.JSX.Element {
  const ringAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isGameOver) {
      ringAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(ringAnim, {
        toValue: 1,
        duration: 1400,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [isGameOver, ringAnim]);

  const dotColor = isGameOver
    ? 'rgba(255,255,255,0.5)'
    : turn === 'X'
      ? GAMING_COLORS.xRed
      : GAMING_COLORS.oBlue;

  const ringScale = ringAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] });
  const ringOpacity = ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] });
  const hotStreak = streakCount >= 2;

  return (
    <View style={styles.strip}>
      <View style={styles.left}>
        <View style={styles.dotWrap}>
          {!isGameOver ? (
            <Animated.View
              style={[
                styles.ring,
                {
                  borderColor: dotColor,
                  opacity: ringOpacity,
                  transform: [{ scale: ringScale }],
                },
              ]}
            />
          ) : null}
          <View style={[styles.dot, { backgroundColor: dotColor }]} />
        </View>
        <Text style={[styles.turnText, { color: dotColor }]} numberOfLines={1}>
          {label.toUpperCase()}
        </Text>
      </View>

      <View style={[styles.streakChip, hotStreak && styles.streakHot]}>
        <Text style={[styles.streakText, hotStreak && styles.streakHotText]}>
          🔥 {streakCount} STREAK
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: GAMING_COLORS.glassBorder,
    backgroundColor: 'rgba(18, 20, 30, 0.78)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    gap: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  dotWrap: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  ring: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  turnText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
    flexShrink: 1,
  },
  streakChip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  streakHot: {
    borderColor: 'rgba(255, 59, 92, 0.5)',
    backgroundColor: 'rgba(255, 59, 92, 0.16)',
  },
  streakText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.68)',
  },
  streakHotText: {
    color: '#FF5C77',
    textShadowColor: 'rgba(255, 59, 92, 0.8)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
});
