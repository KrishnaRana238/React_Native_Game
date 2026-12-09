import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { GAMING_COLORS } from '../theme/theme';

type IconsProps = {
  name: string;
  isWinning?: boolean;
  isDimmed?: boolean;
  markStyle?: 'classic' | 'rounded';
};

const Icons = ({
  name,
  isWinning = false,
  isDimmed = false,
  markStyle = 'classic',
}: IconsProps) => {
  // Two-stroke X drawing animations
  const stroke1Anim = useRef(new Animated.Value(0)).current;
  const stroke2Anim = useRef(new Animated.Value(0)).current;

  // Sweeping O drawing animation
  const circleScaleAnim = useRef(new Animated.Value(0.35)).current;
  const circleSweepAnim = useRef(new Animated.Value(0)).current;

  // Winning pulse (1.05x over 1250ms) + outer glow bloom
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (name === 'cross') {
      stroke1Anim.setValue(0);
      stroke2Anim.setValue(0);
      Animated.sequence([
        Animated.timing(stroke1Anim, {
          toValue: 1,
          duration: 145,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stroke2Anim, {
          toValue: 1,
          duration: 145,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (name === 'circle') {
      circleScaleAnim.setValue(0.35);
      circleSweepAnim.setValue(0);
      Animated.parallel([
        Animated.spring(circleScaleAnim, {
          toValue: 1,
          tension: 160,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(circleSweepAnim, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [name, stroke1Anim, stroke2Anim, circleScaleAnim, circleSweepAnim]);

  useEffect(() => {
    if (isWinning) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 625,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 625,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      const glow = Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 625,
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0.25,
            duration: 625,
            useNativeDriver: true,
          }),
        ]),
      );
      pulse.start();
      glow.start();
      return () => {
        pulse.stop();
        glow.stop();
      };
    } else {
      pulseAnim.setValue(1);
      glowAnim.setValue(0);
    }
  }, [isWinning, pulseAnim, glowAnim]);

  const circleRotate = circleSweepAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-135deg', '0deg'],
  });

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.15, 0.72],
  });

  const barRadius = markStyle === 'rounded' ? 4 : 1.5;

  if (name === 'cross') {
    return (
      <Animated.View
        style={[
          styles.iconContainer,
          {
            opacity: isDimmed ? 0.28 : 1,
            transform: [{ scale: pulseAnim }],
          },
        ]}>
        {isWinning ? (
          <Animated.View style={[styles.glowBloom, styles.glowX, { opacity: glowOpacity }]} />
        ) : (
          <View style={[styles.subtleHalo, styles.haloX]} />
        )}
        <Animated.View
          style={[
            styles.crossBar,
            {
              borderRadius: barRadius,
              transform: [{ rotate: '45deg' }, { scaleX: stroke1Anim }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.crossBar,
            {
              borderRadius: barRadius,
              transform: [{ rotate: '-45deg' }, { scaleX: stroke2Anim }],
            },
          ]}
        />
      </Animated.View>
    );
  }

  if (name === 'circle') {
    return (
      <Animated.View
        style={[
          styles.iconContainer,
          {
            opacity: isDimmed ? 0.28 : 1,
            transform: [
              { scale: Animated.multiply(circleScaleAnim, pulseAnim) },
              { rotate: circleRotate },
            ],
          },
        ]}>
        {isWinning ? (
          <Animated.View style={[styles.glowBloom, styles.glowO, { opacity: glowOpacity }]} />
        ) : (
          <View style={[styles.subtleHalo, styles.haloO]} />
        )}
        <View
          style={[
            styles.circleRing,
            markStyle === 'rounded' ? styles.circleRingThick : styles.circleRingClassic,
          ]}
        />
      </Animated.View>
    );
  }

  return <View style={styles.iconContainer} />;
};

const styles = StyleSheet.create({
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 54,
    height: 54,
  },
  crossBar: {
    position: 'absolute',
    width: 46,
    height: 6.5,
    backgroundColor: GAMING_COLORS.xRed,
    shadowColor: GAMING_COLORS.xRed,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 8,
    elevation: 6,
  },
  circleRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderColor: GAMING_COLORS.oBlue,
    shadowColor: GAMING_COLORS.oBlue,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 8,
    elevation: 6,
  },
  circleRingClassic: {
    borderWidth: 5.5,
  },
  circleRingThick: {
    borderWidth: 7.5,
  },
  glowBloom: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
  },
  glowX: {
    backgroundColor: 'rgba(255, 59, 92, 0.34)',
  },
  glowO: {
    backgroundColor: 'rgba(56, 189, 248, 0.34)',
  },
  subtleHalo: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  haloX: {
    backgroundColor: 'rgba(255, 59, 92, 0.1)',
  },
  haloO: {
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
  },
});

export default React.memo(Icons);
