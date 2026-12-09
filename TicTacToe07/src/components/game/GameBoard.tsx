import React, { useCallback, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Icons from '../Icons';
import { BoardCell, PlayerMark, ThemeId } from '../../types/models';
import { GAMING_COLORS, PALETTES } from '../../theme/theme';

interface CellProps {
  index: number;
  cell: BoardCell;
  size: number;
  turn: PlayerMark;
  disabled: boolean;
  isWinning: boolean;
  isDimmed: boolean;
  markStyle: 'classic' | 'rounded';
  palette: (typeof PALETTES)[ThemeId];
  onMove: (index: number) => void;
}

const BoardCellView = React.memo(function BoardCellItem({
  index,
  cell,
  size,
  turn,
  disabled,
  isWinning,
  isDimmed,
  markStyle,
  palette,
  onMove,
}: CellProps): React.JSX.Element {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const rippleAnim = useRef(new Animated.Value(0)).current;
  const sheenAnim = useRef(new Animated.Value(0)).current;

  const triggerInvalidFeedback = useCallback(() => {
    shakeAnim.setValue(0);
    rippleAnim.setValue(0.8);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: -8, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 8, duration: 65, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -6, duration: 60, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 5, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 105, useNativeDriver: true }),
      ]),
      Animated.timing(rippleAnim, { toValue: 0, duration: 340, useNativeDriver: true }),
    ]).start();
  }, [shakeAnim, rippleAnim]);

  const handlePressIn = useCallback(() => {
    if (disabled) { return; }
    if (cell === null) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1.03, tension: 320, friction: 12, useNativeDriver: true }),
        Animated.timing(sheenAnim, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]).start();
    }
  }, [disabled, cell, scaleAnim, sheenAnim]);

  const handlePressOut = useCallback(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, tension: 240, friction: 10, useNativeDriver: true }),
      Animated.timing(sheenAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
    ]).start();
  }, [scaleAnim, sheenAnim]);

  const handlePress = useCallback(() => {
    if (disabled) { return; }
    if (cell !== null) {
      triggerInvalidFeedback();
      return;
    }
    onMove(index);
  }, [disabled, cell, index, onMove, triggerInvalidFeedback]);

  const activeColor = turn === 'X' ? palette.x : palette.o;
  const cellBg =
    cell === 'X'
      ? palette.xBg
      : cell === 'O'
        ? palette.oBg
        : palette.card;
  const cellBorder = isWinning
    ? cell === 'X'
      ? palette.x
      : palette.o
    : cell === 'X'
      ? 'rgba(255, 59, 92, 0.36)'
      : cell === 'O'
        ? 'rgba(56, 189, 248, 0.36)'
        : 'rgba(255, 255, 255, 0.09)';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Cell ${index + 1}${cell ? `, ${cell}` : ', empty'}`}
      disabled={disabled}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}>
      <Animated.View
        style={[
          styles.cell,
          {
            width: size,
            height: size,
            backgroundColor: cellBg,
            borderColor: cellBorder,
            borderWidth: isWinning ? 2 : 1,
            opacity: isDimmed ? 0.38 : 1,
            transform: [{ scale: scaleAnim }, { translateX: shakeAnim }],
          },
          isWinning && {
            shadowColor: cell === 'X' ? palette.x : palette.o,
            shadowOpacity: 0.7,
            shadowRadius: 14,
            elevation: 8,
          },
        ]}>
        {/* Raised top-left highlight edge */}
        <View pointerEvents="none" style={styles.cellTopHighlight} />

        {/* Empty press sheen */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sheenOverlay,
            {
              borderColor: activeColor,
              opacity: sheenAnim,
            },
          ]}
        />

        {/* Invalid tap red ripple */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.invalidRipple,
            { opacity: rippleAnim },
          ]}
        />

        <Icons
          name={cell === 'X' ? 'cross' : cell === 'O' ? 'circle' : 'empty'}
          isWinning={isWinning}
          isDimmed={isDimmed}
          markStyle={markStyle}
        />
      </Animated.View>
    </Pressable>
  );
});

export function GameBoard({
  theme,
  board,
  turn = 'X',
  disabled,
  winningLine,
  markStyle,
  onMove,
}: {
  theme: ThemeId;
  board: readonly BoardCell[];
  turn?: PlayerMark;
  disabled: boolean;
  winningLine: readonly number[] | null;
  markStyle: 'classic' | 'rounded';
  onMove: (index: number) => void;
}): React.JSX.Element {
  const { width, height } = useWindowDimensions();
  const palette = PALETTES[theme];
  // Responsive board size tailored for compact and large phones
  const boardMax = Math.min(width - 44, height * 0.42, 340);
  const cellSize = Math.floor((boardMax - 30) / 3);
  const hasWinner = Boolean(winningLine && winningLine.length > 0);
  const auraColor = turn === 'X' ? 'rgba(255, 59, 92, 0.16)' : 'rgba(56, 189, 248, 0.16)';
  const auraBorder = turn === 'X' ? 'rgba(255, 59, 92, 0.24)' : 'rgba(56, 189, 248, 0.24)';

  return (
    <View style={styles.wrapper}>
      {/* Turn-colored subtle board aura */}
      <View
        pointerEvents="none"
        style={[
          styles.aura,
          {
            backgroundColor: auraColor,
            borderColor: auraBorder,
          },
        ]}
      />
      <View accessibilityLabel="Tic Tac Toe board" style={styles.board}>
        {[0, 1, 2].map(row => (
          <View key={row} style={styles.row}>
            {[0, 1, 2].map(column => {
              const index = row * 3 + column;
              const cell = board[index];
              const winning = winningLine?.includes(index) ?? false;
              const dimmed = hasWinner && !winning;
              return (
                <BoardCellView
                  key={index}
                  index={index}
                  cell={cell}
                  size={cellSize}
                  turn={turn}
                  disabled={disabled}
                  isWinning={winning}
                  isDimmed={dimmed}
                  markStyle={markStyle}
                  palette={palette}
                  onMove={onMove}
                />
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

export const nextMark = (mark: PlayerMark): PlayerMark => (mark === 'X' ? 'O' : 'X');

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'center',
    padding: 8,
    borderRadius: 30,
    position: 'relative',
  },
  aura: {
    ...StyleSheet.absoluteFill,
    borderRadius: 30,
    borderWidth: 1,
  },
  board: {
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    margin: 5,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 5,
  },
  cellTopHighlight: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  sheenOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: 24,
    borderWidth: 1.5,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  invalidRipple: {
    ...StyleSheet.absoluteFill,
    borderRadius: 24,
    backgroundColor: GAMING_COLORS.crimson,
  },
});
