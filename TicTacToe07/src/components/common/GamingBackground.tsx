import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * Pure black gaming canvas with slow-drifting crimson & electric-blue
 * background glow pools and a subtle edge vignette.
 */
export const GamingBackground = React.memo(function GamingBackgroundView(): React.JSX.Element {
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 13_000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 13_000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const crimsonTx = drift.interpolate({ inputRange: [0, 1], outputRange: [-18, 22] });
  const crimsonTy = drift.interpolate({ inputRange: [0, 1], outputRange: [-12, 24] });
  const blueTx = drift.interpolate({ inputRange: [0, 1], outputRange: [20, -20] });
  const blueTy = drift.interpolate({ inputRange: [0, 1], outputRange: [16, -22] });
  const poolScale = drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });

  return (
    <View pointerEvents="none" style={styles.root}>
      {/* Top-left crimson glow pool */}
      <Animated.View
        style={[
          styles.pool,
          styles.crimsonOuter,
          { transform: [{ translateX: crimsonTx }, { translateY: crimsonTy }, { scale: poolScale }] },
        ]}
      />
      <Animated.View
        style={[
          styles.poolInner,
          styles.crimsonInner,
          { transform: [{ translateX: crimsonTx }, { translateY: crimsonTy }] },
        ]}
      />

      {/* Bottom-right electric blue glow pool */}
      <Animated.View
        style={[
          styles.pool,
          styles.blueOuter,
          { transform: [{ translateX: blueTx }, { translateY: blueTy }, { scale: poolScale }] },
        ]}
      />
      <Animated.View
        style={[
          styles.poolInner,
          styles.blueInner,
          { transform: [{ translateX: blueTx }, { translateY: blueTy }] },
        ]}
      />

      {/* Center subtle purple overlap haze */}
      <View style={styles.centerHaze} />

      {/* Subtle grain + edge vignette framing so the board stays brightest */}
      <View style={styles.vignetteTop} />
      <View style={styles.vignetteBottom} />
      <View style={styles.vignetteLeft} />
      <View style={styles.vignetteRight} />
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  pool: {
    position: 'absolute',
    width: 380,
    height: 380,
    borderRadius: 190,
  },
  poolInner: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
  },
  crimsonOuter: {
    top: -110,
    left: -110,
    backgroundColor: 'rgba(255, 46, 76, 0.14)',
  },
  crimsonInner: {
    top: -50,
    left: -50,
    backgroundColor: 'rgba(255, 46, 76, 0.12)',
  },
  blueOuter: {
    bottom: -110,
    right: -110,
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
  },
  blueInner: {
    bottom: -50,
    right: -50,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
  },
  centerHaze: {
    position: 'absolute',
    top: '28%',
    left: '15%',
    width: '70%',
    height: '44%',
    borderRadius: 200,
    backgroundColor: 'rgba(110, 40, 150, 0.06)',
  },
  vignetteTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  vignetteBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  vignetteLeft: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  vignetteRight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
});
