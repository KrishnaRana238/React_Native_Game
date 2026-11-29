import React, {useEffect, useRef} from 'react';
import {Animated, StyleSheet, View} from 'react-native';
import Icon from 'react-native-vector-icons/FontAwesome';

type IconsProps = {
  name: string;
  isWinning?: boolean;
};

const Icons = ({name, isWinning = false}: IconsProps) => {
  // Pop-in animation when a mark is placed
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  // Winning pulse animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (name === 'cross' || name === 'circle') {
      // Bounce-in effect when mark is placed
      scaleAnim.setValue(0);
      rotateAnim.setValue(0);
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 150,
          friction: 6,
          useNativeDriver: true,
        }),
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [name, scaleAnim, rotateAnim]);

  // Winning pulse loop
  useEffect(() => {
    if (isWinning) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.25,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ]),
      );
      const glow = Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0,
            duration: 600,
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

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.6],
  });

  switch (name) {
    case 'circle':
      return (
        <Animated.View
          style={[
            styles.iconContainer,
            {
              transform: [{scale: Animated.multiply(scaleAnim, pulseAnim)}],
            },
          ]}>
          {isWinning && (
            <Animated.View
              style={[
                styles.glowCircle,
                styles.glowO,
                {opacity: glowOpacity},
              ]}
            />
          )}
          <Icon name="circle-thin" size={42} color="#FF6B6B" />
        </Animated.View>
      );
    case 'cross':
      return (
        <Animated.View
          style={[
            styles.iconContainer,
            {
              transform: [
                {scale: Animated.multiply(scaleAnim, pulseAnim)},
                {rotate: spin},
              ],
            },
          ]}>
          {isWinning && (
            <Animated.View
              style={[
                styles.glowCircle,
                styles.glowX,
                {opacity: glowOpacity},
              ]}
            />
          )}
          <Icon name="times" size={42} color="#4ECDC4" />
        </Animated.View>
      );
    default:
      return (
        <View style={styles.emptyCell}>
          <Icon name="pencil" size={20} color="rgba(255,255,255,0.08)" />
        </View>
      );
  }
};

const styles = StyleSheet.create({
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 56,
    height: 56,
  },
  emptyCell: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 56,
    height: 56,
    opacity: 0.4,
  },
  glowCircle: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  glowX: {
    backgroundColor: 'rgba(78, 205, 196, 0.35)',
  },
  glowO: {
    backgroundColor: 'rgba(255, 107, 107, 0.35)',
  },
});

export default React.memo(Icons);
