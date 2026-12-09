import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

const COLORS = ['#4ECDC4', '#FF6B6B', '#FFD166', '#A78BFA', '#FFFFFF', '#F472B6'];
const fraction = (seed: number): number => Math.abs((Math.sin(seed * 127.1) * 43758.5453) % 1);

export const WinCelebration = React.memo(function WinCelebrationView({ effect = 'confetti' }: { effect?: 'confetti' | 'sparkle' }): React.JSX.Element {
  const { width, height } = useWindowDimensions();
  const progress = useRef<Animated.Value[]>([]);
  if (progress.current.length === 0) { progress.current = Array.from({ length: 34 }, () => new Animated.Value(0)); }
  const pieces = useMemo(() => progress.current.map((value, index) => {
    const seed = fraction(index + 1);
    const lane = index % 4;
    const size = 6 + fraction(index + 18) * 8;
    let x = seed * width; let y = seed * height; let burstX = 0; let burstY = 0; let driftX = 0; let fallY = height * 0.38;
    if (index < 2) { x = index === 0 ? width * 0.08 : width * 0.82; y = height * 0.72; burstX = index === 0 ? width * 0.12 : -width * 0.12; burstY = -height * 0.38; fallY = height * 0.18; }
    else if (lane === 0) { x = -size; y = height * (0.18 + seed * 0.52); burstX = 70 + seed * 120; burstY = -70 - seed * 140; driftX = 30 + seed * 90; fallY = height * 0.34; }
    else if (lane === 1) { x = width + size; y = height * (0.18 + seed * 0.52); burstX = -70 - seed * 120; burstY = -70 - seed * 140; driftX = -30 - seed * 90; fallY = height * 0.34; }
    else if (lane === 2) { x = seed * width; y = -size; burstX = (seed - 0.5) * 240; burstY = 80 + seed * 100; fallY = height * 0.5; }
    else { x = seed * width; y = height + size; burstX = (seed - 0.5) * 220; burstY = -150 - seed * 110; fallY = height * 0.32; }
    return { index, value, x, y, size, burstX, burstY, driftX, fallY, party: index < 2, circle: index % 3 === 0, color: COLORS[index % COLORS.length] };
  }), [width, height]);

  useEffect(() => {
    const animations = Animated.parallel(progress.current.map((value, index) => Animated.timing(value, {
      toValue: 1, duration: 2480, delay: (index % 6) * 45, easing: Easing.linear, useNativeDriver: true,
    })));
    animations.start();
    return () => animations.stop();
  }, []);

  return <View pointerEvents="none" testID="win-celebration" style={styles.layer}>
    {pieces.map(piece => {
      const translateX = piece.value.interpolate({ inputRange: [0, 0.28, 1], outputRange: [0, piece.burstX, piece.burstX + piece.driftX] });
      const translateY = piece.value.interpolate({ inputRange: [0, 0.28, 0.46, 0.68, 1], outputRange: [0, piece.burstY, piece.burstY + piece.fallY * 0.05, piece.burstY + piece.fallY * 0.23, piece.burstY + piece.fallY] });
      const opacity = piece.value.interpolate({ inputRange: [0, 0.08, 0.72, 1], outputRange: [0, 1, 0.9, 0] });
      const rotation = piece.value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.index % 2 ? -720 : 720}deg`] });
      const transform = [{ translateX }, { translateY }, { rotate: rotation }, { scale: piece.value.interpolate({ inputRange: [0, 0.12, 0.9, 1], outputRange: [0.35, 1, 1, 0.55] }) }];
      return piece.party && effect === 'confetti'
        ? <Animated.Text key={piece.index} accessible={false} style={[styles.popper, { left: piece.x, top: piece.y, opacity, transform }]}>🎉</Animated.Text>
        : effect === 'sparkle'
          ? <Animated.Text key={piece.index} accessible={false} style={[styles.sparkle, { left: piece.x, top: piece.y, color: piece.color, opacity, transform }]}>✦</Animated.Text>
          : <Animated.View key={piece.index} style={[styles.piece, piece.circle && styles.circle, { left: piece.x, top: piece.y, width: piece.size, height: piece.circle ? piece.size : Math.max(4, piece.size * 0.65), backgroundColor: piece.color, opacity, transform }]} />;
    })}
  </View>;
});

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, overflow: 'hidden', zIndex: 20, elevation: 20 },
  piece: { position: 'absolute', borderRadius: 2 }, circle: { borderRadius: 999 },
  popper: { position: 'absolute', fontSize: 34, textAlign: 'center' },
  sparkle: { position: 'absolute', fontSize: 19, fontWeight: '900' },
});
