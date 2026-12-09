import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { GAMING_COLORS } from '../../theme/theme';
import { GameMode, SeriesState, ThemeId } from '../../types/models';
import { AppButton } from '../common/ui';

export const MatchResultCard = React.memo(function MatchResultCardView({
  theme,
  mode,
  series,
  currentUserId,
  rematchStatusText,
  onPlayAgain,
  onReturnMenu,
  onShare,
}: {
  theme: ThemeId;
  mode: GameMode;
  series: SeriesState;
  currentUserId?: string;
  rematchStatusText?: string | null;
  onPlayAgain: () => void;
  onReturnMenu: () => void;
  onShare?: () => void;
}): React.JSX.Element {
  const entranceAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    entranceAnim.setValue(0);
    Animated.spring(entranceAnim, {
      toValue: 1,
      tension: 90,
      friction: 9,
      useNativeDriver: true,
    }).start();
  }, [series.completed, series.status, entranceAnim]);

  const scale = entranceAnim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const isDraw = series.status === 'draw' || series.winnerId === null;
  const winner =
    series.winnerId === series.playerA.id
      ? series.playerA
      : series.winnerId === series.playerB.id
        ? series.playerB
        : null;

  let headline = 'DRAW';
  let subtitle = 'All rounds finished even.';
  let accentColor = GAMING_COLORS.muted42;

  if (!isDraw && winner) {
    const isPlayerA = winner.id === series.playerA.id;
    accentColor = isPlayerA ? GAMING_COLORS.xRed : GAMING_COLORS.oBlue;

    if (mode === 'online') {
      const iWon = currentUserId ? winner.id === currentUserId : isPlayerA;
      headline = iWon ? 'Online Victory!' : `${winner.name} Wins`;
      subtitle = iWon ? 'Great match in online arena.' : 'Better luck next match!';
    } else if (mode === 'friend') {
      const iWon = currentUserId ? winner.id === currentUserId : isPlayerA;
      headline = iWon ? 'Friend Match Victory!' : `${winner.name} Wins`;
      subtitle = `${winner.name} takes the friendly series.`;
    } else {
      headline = `${winner.name} Wins!`;
      subtitle = isPlayerA ? 'Player 1 wins the series.' : 'Player 2 wins the series.';
    }
  } else {
    // Neutral Draw state — zero winner celebration
    headline = 'DRAW';
    subtitle = `Series tied ${series.playerAWins} – ${series.playerBWins} (${series.draws} draw${series.draws === 1 ? '' : 's'})`;
  }

  return (
    <Animated.View
      style={[
        styles.card,
        {
          borderColor: isDraw ? 'rgba(148, 163, 184, 0.35)' : accentColor,
          opacity: entranceAnim,
          transform: [{ scale }],
        },
      ]}>
      <View style={[styles.badge, { borderColor: isDraw ? 'rgba(148,163,184,0.4)' : accentColor }]}>
        <Text style={[styles.badgeText, { color: isDraw ? '#CBD5E1' : accentColor }]}>
          {isDraw ? 'SERIES DRAW' : 'SERIES COMPLETE'}
        </Text>
      </View>

      <Text style={styles.headline}>{headline}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>

      <View style={styles.scoreSummary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel} numberOfLines={1}>{series.playerA.name}</Text>
          <Text style={[styles.summaryVal, { color: GAMING_COLORS.xRed }]}>{series.playerAWins}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>DRAWS</Text>
          <Text style={styles.summaryDrawVal}>{series.draws}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel} numberOfLines={1}>{series.playerB.name}</Text>
          <Text style={[styles.summaryVal, { color: GAMING_COLORS.oBlue }]}>{series.playerBWins}</Text>
        </View>
      </View>

      {rematchStatusText ? <Text style={styles.rematchHint}>{rematchStatusText}</Text> : null}

      <View style={styles.actions}>
        <AppButton theme={theme} label="Play Again" onPress={onPlayAgain} />
        {onShare ? <AppButton theme={theme} label="Share Result" secondary onPress={onShare} /> : null}
        <AppButton theme={theme} label="Return to Menu" secondary onPress={onReturnMenu} />
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1.5,
    backgroundColor: 'rgba(14, 16, 26, 0.94)',
    padding: 18,
    gap: 10,
    alignItems: 'center',
  },
  badge: {
    borderRadius: 99,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.6,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 13,
    textAlign: 'center',
  },
  scoreSummary: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginVertical: 4,
  },
  summaryItem: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 4,
  },
  summaryLabel: {
    color: 'rgba(255,255,255,0.52)',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  summaryVal: {
    fontSize: 22,
    fontWeight: '900',
    marginTop: 2,
  },
  summaryDrawVal: {
    fontSize: 20,
    fontWeight: '800',
    color: '#CBD5E1',
    marginTop: 2,
  },
  rematchHint: {
    color: GAMING_COLORS.oBlue,
    fontSize: 12,
    fontWeight: '700',
  },
  actions: {
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
});
