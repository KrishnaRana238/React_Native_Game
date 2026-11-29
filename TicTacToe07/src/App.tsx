import React, {
  JSX,
  useState,
  useCallback,
  useRef,
  useEffect,
  useMemo,
} from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Snackbar } from 'react-native-snackbar';
import Icons from './components/Icons';

// ─── Constants ───────────────────────────────────────────────────────
const GRID_MAX_SIZE = 380;

const WINNING_COMBOS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

const COLORS = {
  bg: '#1a1a2e',
  surface: '#16213e',
  surfaceLight: '#1f2f50',
  border: 'rgba(255,255,255,0.08)',
  borderActive: 'rgba(255,255,255,0.15)',
  x: '#4ECDC4',
  o: '#FF6B6B',
  white: '#FFFFFF',
  whiteAlpha: 'rgba(255,255,255,0.7)',
  whiteDim: 'rgba(255,255,255,0.4)',
  winBg: '#2d6a4f',
  drawBg: '#e76f51',
  button: '#8D3DAF',
  buttonNewGame: '#2d6a4f',
  shadow: '#000000',
  inputBorder: 'rgba(255,255,255,0.15)',
  inputBorderFocus: 'rgba(78, 205, 196, 0.6)',
  error: '#e74c3c',
};

const EMPTY_BOARD = new Array(9).fill('empty');

// ─── Helper ──────────────────────────────────────────────────────────
export function findWinningLine(board: string[]): number[] | null {
  for (const combo of WINNING_COMBOS) {
    const [a, b, c] = combo;
    if (
      board[a] !== 'empty' &&
      board[a] === board[b] &&
      board[b] === board[c]
    ) {
      return combo;
    }
  }
  return null;
}

// ─── Cell Component ──────────────────────────────────────────────────
type CellProps = {
  item: string;
  index: number;
  size: number;
  isWinning: boolean;
  isGameOver: boolean;
  onPress: (index: number) => void;
};

const Cell = React.memo(
  ({ item, index, size, isWinning, isGameOver, onPress }: CellProps) => {
    const pressAnim = useRef(new Animated.Value(1)).current;

    const handlePressIn = useCallback(() => {
      if (item === 'empty' && !isGameOver) {
        Animated.spring(pressAnim, {
          toValue: 0.9,
          tension: 300,
          friction: 10,
          useNativeDriver: true,
        }).start();
      }
    }, [item, isGameOver, pressAnim]);

    const handlePressOut = useCallback(() => {
      Animated.spring(pressAnim, {
        toValue: 1,
        tension: 200,
        friction: 8,
        useNativeDriver: true,
      }).start();
    }, [pressAnim]);

    const handlePress = useCallback(() => {
      onPress(index);
    }, [index, onPress]);

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Board cell ${index + 1}${
          item === 'empty' ? ', empty' : `, ${item}`
        }`}
        disabled={isGameOver || item !== 'empty'}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
      >
        <Animated.View
          style={[
            styles.card,
            { height: size, width: size },
            isWinning && styles.cardWinning,
            { transform: [{ scale: pressAnim }] },
          ]}
        >
          <Icons name={item} isWinning={isWinning} />
        </Animated.View>
      </Pressable>
    );
  },
);

// ─── Score Badge Component ───────────────────────────────────────────
type ScoreBadgeProps = {
  label: string;
  score: number;
  color: string;
  compact: boolean;
};

const ScoreBadge = React.memo(
  ({ label, score, color, compact }: ScoreBadgeProps) => {
    const bounceAnim = useRef(new Animated.Value(1)).current;
    const prevScore = useRef(score);

    useEffect(() => {
      if (score !== prevScore.current) {
        prevScore.current = score;
        bounceAnim.setValue(1.4);
        Animated.spring(bounceAnim, {
          toValue: 1,
          tension: 200,
          friction: 6,
          useNativeDriver: true,
        }).start();
      }
    }, [score, bounceAnim]);

    return (
      <View
        style={[
          styles.scoreBadge,
          compact && styles.scoreBadgeCompact,
          { borderColor: color },
        ]}
      >
        <Text
          style={[
            styles.scoreLabel,
            compact && styles.scoreLabelCompact,
            { color },
          ]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {label}
        </Text>
        <Animated.Text
          style={[
            styles.scoreValue,
            { color, transform: [{ scale: bounceAnim }] },
          ]}
        >
          {score}
        </Animated.Text>
      </View>
    );
  },
);

// ─── Player Card Component (turn indicator above the board) ──────────
type PlayerCardProps = {
  name: string;
  symbol: string;
  color: string;
  isActive: boolean;
  compact: boolean;
};

const PlayerCard = React.memo(
  ({ name, symbol, color, isActive, compact }: PlayerCardProps) => {
    const glowAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      if (isActive) {
        const loop = Animated.loop(
          Animated.sequence([
            Animated.timing(glowAnim, {
              toValue: 1,
              duration: 1000,
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 0,
              duration: 1000,
              useNativeDriver: true,
            }),
          ]),
        );
        loop.start();
        return () => loop.stop();
      } else {
        glowAnim.setValue(0);
      }
    }, [isActive, glowAnim]);

    const borderOpacity = glowAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.4, 1],
    });

    return (
      <Animated.View
        style={[
          styles.playerCard,
          compact && styles.playerCardCompact,
          { borderColor: color },
          isActive ? styles.playerCardActive : styles.playerCardInactive,
        ]}
      >
        <Text style={[styles.playerCardSymbol, { color }]}>{symbol}</Text>
        <Text
          style={styles.playerCardName}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {name}
        </Text>
        {isActive && (
          <Animated.View
            style={[
              styles.activeIndicator,
              { backgroundColor: color, opacity: borderOpacity },
            ]}
          />
        )}
      </Animated.View>
    );
  },
);

// ─── Animated Button Component ───────────────────────────────────────
type AnimatedButtonProps = {
  label: string;
  onPress: () => void;
  bgColor: string;
  style?: object;
};

const AnimatedButton = React.memo(
  ({ label, onPress, bgColor, style }: AnimatedButtonProps) => {
    const scaleAnim = useRef(new Animated.Value(1)).current;

    const handlePressIn = useCallback(() => {
      Animated.spring(scaleAnim, {
        toValue: 0.93,
        tension: 300,
        friction: 10,
        useNativeDriver: true,
      }).start();
    }, [scaleAnim]);

    const handlePressOut = useCallback(() => {
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 200,
        friction: 8,
        useNativeDriver: true,
      }).start();
    }, [scaleAnim]);

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
      >
        <Animated.View
          style={[
            styles.gameBtn,
            { backgroundColor: bgColor, transform: [{ scale: scaleAnim }] },
            style,
          ]}
        >
          <Text style={styles.gameBtnText}>{label}</Text>
        </Animated.View>
      </Pressable>
    );
  },
);

// ─── Background Orbs (shared by both screens) ───────────────────────
const BackgroundOrbs = React.memo(() => {
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 4000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 4000,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  const orbOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.03, 0.08],
  });

  return (
    <>
      <Animated.View
        style={[styles.bgOrb, styles.bgOrbTop, { opacity: orbOpacity }]}
      />
      <Animated.View
        style={[styles.bgOrb, styles.bgOrbBottom, { opacity: orbOpacity }]}
      />
    </>
  );
});

// Short-lived, native-driven celebration. Animating transforms and opacity
// keeps the burst smooth without re-rendering the board on every frame.
const CONFETTI_COLORS = [
  '#4ECDC4',
  '#FF6B6B',
  '#FFD166',
  '#A78BFA',
  '#FFFFFF',
  '#F472B6',
];

function randomFraction(seed: number) {
  return (Math.sin(seed * 127.1) * 43758.5453) % 1;
}

const WinCelebration = React.memo(() => {
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(true);
  const progressValues = useRef<Animated.Value[]>([]);
  if (progressValues.current.length === 0) {
    progressValues.current = Array.from(
      { length: 34 },
      () => new Animated.Value(0),
    );
  }

  const particles = useMemo(
    () =>
      progressValues.current.map((_, index) => {
        const lane = index % 4;
        const value = Math.abs(randomFraction(index + 1));
        const size = 6 + Math.abs(randomFraction(index + 17)) * 8;
        let left = value * width;
        let top = value * height;
        let launchX = 0;
        let launchY = 0;
        let fallX = 0;
        let fallY = height * 0.4;

        if (index < 2) {
          left = index === 0 ? width * 0.08 : width * 0.82;
          top = height * 0.72;
          launchX = index === 0 ? width * 0.12 : -width * 0.12;
          launchY = -height * 0.38;
          fallX = index === 0 ? width * 0.04 : -width * 0.04;
          fallY = height * 0.18;
        } else if (lane === 0) {
          left = -size;
          top = height * (0.18 + value * 0.52);
          launchX = 70 + value * 120;
          launchY = -70 - value * 140;
          fallX = 30 + value * 90;
          fallY = height * 0.34;
        } else if (lane === 1) {
          left = width + size;
          top = height * (0.18 + value * 0.52);
          launchX = -70 - value * 120;
          launchY = -70 - value * 140;
          fallX = -30 - value * 90;
          fallY = height * 0.34;
        } else if (lane === 2) {
          left = value * width;
          top = -size;
          launchX = (value - 0.5) * 240;
          launchY = 80 + value * 100;
          fallX = (value - 0.5) * 100;
          fallY = height * 0.5;
        } else {
          left = value * width;
          top = height + size;
          launchX = (value - 0.5) * 220;
          launchY = -150 - value * 110;
          fallX = (value - 0.5) * 90;
          fallY = height * 0.32;
        }

        return {
          index,
          left,
          top,
          size,
          launchX,
          launchY,
          fallX,
          fallY,
          color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
          progress: progressValues.current[index],
          partyPopper: index < 2,
          circle: index % 3 === 0,
          wide: index % 5 === 0,
        };
      }),
    [width, height],
  );

  useEffect(() => {
    const burst = Animated.parallel(
      progressValues.current.map((progress, index) =>
        Animated.timing(progress, {
          toValue: 1,
          duration: 2480,
          delay: (index % 6) * 45,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ),
    );
    burst.start(({ finished }) => {
      if (finished) {
        setVisible(false);
      }
    });
    return () => burst.stop();
  }, []);

  if (!visible) {
    return null;
  }

  return (
    <View
      testID="win-celebration"
      pointerEvents="none"
      style={styles.celebrationLayer}
    >
      {particles.map(particle => {
        const { progress } = particle;
        const burstX = progress.interpolate({
          inputRange: [0, 0.28, 1],
          outputRange: [0, particle.launchX, particle.launchX + particle.fallX],
        });
        const burstY = progress.interpolate({
          inputRange: [0, 0.28, 1],
          outputRange: [0, particle.launchY, particle.launchY + particle.fallY],
        });
        const opacity = progress.interpolate({
          inputRange: [0, 0.08, 0.72, 1],
          outputRange: [0, 1, 0.9, 0],
        });
        const rotation = progress.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', `${particle.index % 2 ? -720 : 720}deg`],
        });
        const scale = progress.interpolate({
          inputRange: [0, 0.12, 0.9, 1],
          outputRange: [0.35, 1, 1, 0.55],
        });
        const transform = [
          { translateX: burstX },
          { translateY: burstY },
          { rotate: rotation },
          { scale },
        ];

        if (particle.partyPopper) {
          return (
            <Animated.Text
              key={particle.index}
              accessible={false}
              style={[
                styles.partyPopper,
                { left: particle.left, top: particle.top, opacity, transform },
              ]}
            >
              🎉
            </Animated.Text>
          );
        }

        return (
          <Animated.View
            key={particle.index}
            style={[
              styles.confettiPiece,
              particle.circle && styles.confettiCircle,
              particle.wide && styles.confettiWide,
              {
                left: particle.left,
                top: particle.top,
                width: particle.wide ? particle.size * 1.7 : particle.size,
                height: particle.circle
                  ? particle.size
                  : Math.max(4, particle.size * 0.65),
                backgroundColor: particle.color,
                opacity,
                transform,
              },
            ]}
          />
        );
      })}
    </View>
  );
});

// ─── Registration Screen ─────────────────────────────────────────────
type RegistrationScreenProps = {
  onStart: (p1Name: string, p2Name: string) => void;
};

const RegistrationScreen = ({ onStart }: RegistrationScreenProps) => {
  const [player1, setPlayer1] = useState('');
  const [player2, setPlayer2] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Entrance animation
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 80,
        friction: 10,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleStart = useCallback(() => {
    const name1 = player1.trim();
    const name2 = player2.trim();

    if (!name1 || !name2) {
      setErrorMsg('Please enter both player names');
      return;
    }
    if (name1.toLowerCase() === name2.toLowerCase()) {
      setErrorMsg('Player names must be different');
      return;
    }
    setErrorMsg('');
    onStart(name1, name2);
  }, [player1, player2, onStart]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.registrationScroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            <BackgroundOrbs />

            <Animated.View
              style={[
                styles.registrationContent,
                { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
              ]}
            >
              {/* Title */}
              <Text style={styles.title}>Tic Tac Toe</Text>
              <Text style={styles.subtitle}>Enter player names to begin</Text>

              {/* Player 1 Input */}
              <View style={styles.inputGroup}>
                <View style={styles.inputLabelRow}>
                  <Text style={[styles.inputSymbol, { color: COLORS.x }]}>
                    ✕
                  </Text>
                  <Text style={styles.inputLabel}>Player 1</Text>
                </View>
                <TextInput
                  style={[styles.textInput, styles.textInputX]}
                  placeholder="Enter name..."
                  placeholderTextColor={COLORS.whiteDim}
                  value={player1}
                  onChangeText={setPlayer1}
                  maxLength={15}
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </View>

              {/* Player 2 Input */}
              <View style={styles.inputGroup}>
                <View style={styles.inputLabelRow}>
                  <Text style={[styles.inputSymbol, { color: COLORS.o }]}>
                    ○
                  </Text>
                  <Text style={styles.inputLabel}>Player 2</Text>
                </View>
                <TextInput
                  style={[styles.textInput, styles.textInputO]}
                  placeholder="Enter name..."
                  placeholderTextColor={COLORS.whiteDim}
                  value={player2}
                  onChangeText={setPlayer2}
                  maxLength={15}
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={handleStart}
                />
              </View>

              {/* Error Message */}
              {errorMsg !== '' && (
                <Text style={styles.errorText}>{errorMsg}</Text>
              )}

              {/* Start Button */}
              <AnimatedButton
                label="🎮  Start Game"
                onPress={handleStart}
                bgColor={COLORS.button}
                style={styles.startBtn}
              />
            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// ─── Main App ────────────────────────────────────────────────────────
function App(): JSX.Element {
  const { width: screenWidth } = useWindowDimensions();
  // Reserve 18pt for the three cells' horizontal margins.
  const cellSize = (Math.min(screenWidth - 48, GRID_MAX_SIZE) - 18) / 3;
  // Registration state
  const [gameStarted, setGameStarted] = useState(false);
  const [playerNames, setPlayerNames] = useState({
    p1: 'Player 1',
    p2: 'Player 2',
  });

  // Game state
  const [isCross, setIsCross] = useState<boolean>(true);
  const [gameWinner, setGameWinner] = useState<string>('');
  const [gameState, setGameState] = useState<string[]>([...EMPTY_BOARD]);
  const [winningCells, setWinningCells] = useState<number[]>([]);
  const [scores, setScores] = useState({ x: 0, o: 0, draws: 0 });
  const boardRef = useRef<string[]>([...EMPTY_BOARD]);
  const gameWinnerRef = useRef('');
  const crossTurnRef = useRef(true);

  // Animations
  const bannerAnim = useRef(new Animated.Value(0)).current;
  const boardFadeAnim = useRef(new Animated.Value(1)).current;
  const celebrateAnim = useRef(new Animated.Value(0)).current;
  const screenFadeAnim = useRef(new Animated.Value(0)).current;

  // Screen transition when game starts
  useEffect(() => {
    if (gameStarted) {
      screenFadeAnim.setValue(0);
      Animated.timing(screenFadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();
    }
  }, [gameStarted, screenFadeAnim]);

  // Banner slide-in
  useEffect(() => {
    if (!gameStarted) {
      return;
    }
    bannerAnim.setValue(0);
    Animated.spring(bannerAnim, {
      toValue: 1,
      tension: 100,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, [isCross, gameWinner, bannerAnim, gameStarted]);

  // Celebration animation
  useEffect(() => {
    if (gameWinner) {
      celebrateAnim.setValue(0);
      Animated.spring(celebrateAnim, {
        toValue: 1,
        tension: 80,
        friction: 6,
        useNativeDriver: true,
      }).start();
    }
  }, [gameWinner, celebrateAnim]);

  // ── Handlers ───────────────────────────────────────────────────────

  const handleStartGame = useCallback((p1Name: string, p2Name: string) => {
    setPlayerNames({ p1: p1Name, p2: p2Name });
    setGameStarted(true);
  }, []);

  const checkIsWinner = useCallback(
    (board: string[]) => {
      const winLine = findWinningLine(board);
      if (winLine) {
        const winner = board[winLine[0]];
        const winnerName = winner === 'cross' ? playerNames.p1 : playerNames.p2;
        setWinningCells(winLine);
        setGameWinner(`${winnerName} Wins! 🎉`);
        gameWinnerRef.current = `${winnerName} Wins! 🎉`;
        setScores(prev => ({
          ...prev,
          [winner === 'cross' ? 'x' : 'o']:
            prev[winner === 'cross' ? 'x' : 'o'] + 1,
        }));
      } else if (!board.includes('empty')) {
        setGameWinner("It's a Draw! 🤝");
        gameWinnerRef.current = "It's a Draw! 🤝";
        setScores(prev => ({ ...prev, draws: prev.draws + 1 }));
      }
    },
    [playerNames],
  );

  const onChangeItem = useCallback(
    (itemNumber: number) => {
      if (gameWinnerRef.current) {
        Snackbar.show({
          text: gameWinnerRef.current,
          backgroundColor: COLORS.surface,
          textColor: COLORS.white,
          duration: Snackbar.LENGTH_SHORT,
        });
        return;
      }

      if (boardRef.current[itemNumber] !== 'empty') {
        Snackbar.show({
          text: 'That spot is taken!',
          backgroundColor: COLORS.error,
          textColor: COLORS.white,
          duration: Snackbar.LENGTH_SHORT,
        });
        return;
      }

      const newBoard = [...boardRef.current];
      newBoard[itemNumber] = crossTurnRef.current ? 'cross' : 'circle';
      boardRef.current = newBoard;
      setGameState(newBoard);
      crossTurnRef.current = !crossTurnRef.current;
      setIsCross(crossTurnRef.current);
      checkIsWinner(newBoard);
    },
    [checkIsWinner],
  );

  const reloadGame = useCallback(() => {
    if (reloadTimerRef.current) {
      clearTimeout(reloadTimerRef.current);
    }
    Animated.sequence([
      Animated.timing(boardFadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(boardFadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();

    reloadTimerRef.current = setTimeout(() => {
      setIsCross(true);
      crossTurnRef.current = true;
      setGameWinner('');
      gameWinnerRef.current = '';
      setGameState([...EMPTY_BOARD]);
      boardRef.current = [...EMPTY_BOARD];
      setWinningCells([]);
    }, 200);
  }, [boardFadeAnim]);

  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (reloadTimerRef.current) {
        clearTimeout(reloadTimerRef.current);
      }
    },
    [],
  );

  const newMatch = useCallback(() => {
    if (reloadTimerRef.current) {
      clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = null;
    }
    setGameStarted(false);
    setIsCross(true);
    crossTurnRef.current = true;
    setGameWinner('');
    gameWinnerRef.current = '';
    setGameState([...EMPTY_BOARD]);
    boardRef.current = [...EMPTY_BOARD];
    setWinningCells([]);
    setScores({ x: 0, o: 0, draws: 0 });
  }, []);

  // ── Memoized values ────────────────────────────────────────────────
  const winningSet = useMemo(() => new Set(winningCells), [winningCells]);
  const isGameOver = gameWinner !== '';

  // ── Interpolations ─────────────────────────────────────────────────
  const bannerTranslateY = bannerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-20, 0],
  });

  const celebrateScale = celebrateAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.5, 1.1, 1],
  });

  const isDraw = gameWinner.includes('Draw');
  const currentPlayerName = isCross ? playerNames.p1 : playerNames.p2;

  // ── Registration Screen ────────────────────────────────────────────
  if (!gameStarted) {
    return <RegistrationScreen onStart={handleStartGame} />;
  }

  // ── Game Screen ────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />

      <Animated.View style={[styles.container, { opacity: screenFadeAnim }]}>
        <BackgroundOrbs />
        {gameWinner && !isDraw && <WinCelebration key={gameWinner} />}

        {/* Title */}
        <Text style={styles.titleSmall}>Tic Tac Toe</Text>

        {/* Player Cards Row */}
        <View style={styles.playerCardsRow}>
          <PlayerCard
            name={playerNames.p1}
            symbol="✕"
            color={COLORS.x}
            isActive={!isGameOver && isCross}
            compact={screenWidth < 380}
          />
          <Text style={styles.vsText}>VS</Text>
          <PlayerCard
            name={playerNames.p2}
            symbol="○"
            color={COLORS.o}
            isActive={!isGameOver && !isCross}
            compact={screenWidth < 380}
          />
        </View>

        {/* Score Board */}
        <View style={styles.scoreBoard}>
          <ScoreBadge
            label={playerNames.p1}
            score={scores.x}
            color={COLORS.x}
            compact={screenWidth < 380}
          />
          <ScoreBadge
            label="Draw"
            score={scores.draws}
            color={COLORS.whiteAlpha}
            compact={screenWidth < 380}
          />
          <ScoreBadge
            label={playerNames.p2}
            score={scores.o}
            color={COLORS.o}
            compact={screenWidth < 380}
          />
        </View>

        {/* Turn / Winner Banner */}
        <Animated.View
          style={{
            transform: [{ translateY: bannerTranslateY }],
            opacity: bannerAnim,
          }}
        >
          {gameWinner ? (
            <Animated.View
              style={[
                styles.playerInfo,
                isDraw ? styles.drawInfo : styles.winnerInfo,
                { transform: [{ scale: celebrateScale }] },
              ]}
            >
              <Text style={styles.winnerTxt} accessibilityLiveRegion="polite">
                {gameWinner}
              </Text>
            </Animated.View>
          ) : (
            <View
              style={[
                styles.playerInfo,
                isCross ? styles.playerX : styles.playerO,
              ]}
            >
              <Text
                style={[styles.gameTurnTxt, { maxWidth: screenWidth - 100 }]}
                numberOfLines={1}
                ellipsizeMode="tail"
                accessibilityLiveRegion="polite"
              >
                {currentPlayerName}'s Turn
              </Text>
              <View
                style={[
                  styles.turnDot,
                  { backgroundColor: isCross ? COLORS.x : COLORS.o },
                ]}
              />
            </View>
          )}
        </Animated.View>

        {/* Game Grid */}
        <Animated.View
          style={[styles.gridContainer, { opacity: boardFadeAnim }]}
        >
          <View style={styles.grid}>
            {[0, 1, 2].map(row => (
              <View key={row} style={styles.gridRow}>
                {[0, 1, 2].map(column => {
                  const index = row * 3 + column;
                  return (
                    <Cell
                      key={index}
                      item={gameState[index]}
                      index={index}
                      size={cellSize}
                      isWinning={winningSet.has(index)}
                      isGameOver={isGameOver}
                      onPress={onChangeItem}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </Animated.View>

        {/* Action Buttons */}
        <View
          style={[styles.buttonRow, screenWidth < 380 && styles.buttonColumn]}
        >
          <AnimatedButton
            label={gameWinner ? '🔄  Next Round' : '🔄  Restart'}
            onPress={reloadGame}
            bgColor={gameWinner ? COLORS.buttonNewGame : COLORS.button}
          />
          <AnimatedButton
            label="🏠  New Match"
            onPress={newMatch}
            bgColor={COLORS.surface}
            style={styles.secondaryBtn}
          />
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Layout
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: COLORS.bg,
  },
  flex: { flex: 1 },
  registrationScroll: { flexGrow: 1 },

  // Background
  bgOrb: {
    position: 'absolute',
    borderRadius: 200,
    width: 400,
    height: 400,
  },
  bgOrbTop: {
    top: -120,
    right: -100,
    backgroundColor: COLORS.x,
  },
  bgOrbBottom: {
    bottom: -120,
    left: -100,
    backgroundColor: COLORS.o,
  },
  celebrationLayer: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    zIndex: 20,
    elevation: 20,
  },
  confettiPiece: {
    position: 'absolute',
    borderRadius: 2,
  },
  confettiCircle: { borderRadius: 999 },
  confettiWide: { borderRadius: 3 },
  partyPopper: {
    position: 'absolute',
    fontSize: 34,
    textAlign: 'center',
  },

  // Title
  title: {
    fontSize: 34,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 2,
    marginBottom: 8,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  titleSmall: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 2,
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  subtitle: {
    fontSize: 15,
    color: COLORS.whiteAlpha,
    marginBottom: 28,
    textAlign: 'center',
  },

  // Registration
  registrationContent: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  inputGroup: {
    width: '100%',
    marginBottom: 18,
  },
  inputLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputSymbol: {
    fontSize: 20,
    fontWeight: '800',
    marginRight: 8,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.whiteAlpha,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  textInput: {
    width: '100%',
    height: 50,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    fontSize: 16,
    color: COLORS.white,
    fontWeight: '500',
  },
  textInputX: {
    borderColor: 'rgba(78, 205, 196, 0.3)',
  },
  textInputO: {
    borderColor: 'rgba(255, 107, 107, 0.3)',
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  startBtn: {
    marginTop: 10,
    minWidth: 220,
  },

  // Player Cards
  playerCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  playerCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    minWidth: 100,
    maxWidth: 140,
  },
  playerCardActive: { opacity: 1, borderWidth: 2 },
  playerCardInactive: { opacity: 0.5, borderWidth: 1 },
  playerCardCompact: { maxWidth: 108, paddingHorizontal: 10 },
  playerCardSymbol: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 2,
  },
  playerCardName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.white,
    textAlign: 'center',
  },
  activeIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 4,
  },
  vsText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.whiteDim,
    letterSpacing: 1,
  },

  // Score Board
  scoreBoard: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  scoreBadge: {
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    minWidth: 60,
  },
  scoreBadgeCompact: { paddingHorizontal: 8 },
  scoreLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.whiteDim,
    marginBottom: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scoreLabelCompact: { maxWidth: 52 },
  scoreValue: {
    fontSize: 22,
    fontWeight: '800',
  },

  // Turn / Winner Banner
  playerInfo: {
    height: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 24,
    marginBottom: 12,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  gameTurnTxt: {
    fontSize: 16,
    color: COLORS.white,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  turnDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 10,
  },
  playerX: {
    backgroundColor: 'rgba(78, 205, 196, 0.2)',
    borderWidth: 1.5,
    borderColor: COLORS.x,
  },
  playerO: {
    backgroundColor: 'rgba(255, 107, 107, 0.2)',
    borderWidth: 1.5,
    borderColor: COLORS.o,
  },
  winnerInfo: {
    backgroundColor: COLORS.winBg,
    borderWidth: 1.5,
    borderColor: '#52b788',
  },
  drawInfo: {
    backgroundColor: 'rgba(231, 111, 81, 0.25)',
    borderWidth: 1.5,
    borderColor: COLORS.drawBg,
  },
  winnerTxt: {
    fontSize: 18,
    color: COLORS.white,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  // Grid
  gridContainer: {
    marginBottom: 20,
  },
  grid: {
    alignItems: 'center',
  },
  gridRow: {
    flexDirection: 'row',
  },
  card: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    margin: 3,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  cardWinning: {
    backgroundColor: COLORS.surfaceLight,
    borderColor: COLORS.borderActive,
    borderWidth: 2,
  },

  // Buttons
  gameBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    paddingHorizontal: 28,
    borderRadius: 14,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
    minWidth: 150,
  },
  gameBtnText: {
    fontSize: 15,
    color: COLORS.white,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  buttonColumn: {
    flexDirection: 'column',
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});

export default App;
