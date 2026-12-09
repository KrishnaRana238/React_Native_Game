import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GAMING_COLORS } from '../../theme/theme';
import { MatchFormat } from '../../types/models';

export function formatTagline(format: MatchFormat): string {
  if (format === 'single') { return 'BEST OF 1'; }
  if (format === 'bestOf3') { return 'BEST OF 3'; }
  return 'BEST OF 5';
}

export const BrandHeader = React.memo(function BrandHeaderView({
  tagline,
  compact = false,
}: {
  tagline?: string;
  compact?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.wrap}>
      <Text style={[styles.wordmark, compact && styles.wordmarkCompact]}>
        <Text style={styles.tic}>TIC </Text>
        <Text style={styles.tac}>TAC </Text>
        <Text style={styles.toe}>TOE</Text>
      </Text>
      <View style={styles.rule}>
        <View style={[styles.ruleSegment, { backgroundColor: GAMING_COLORS.xRed }]} />
        <View style={[styles.ruleSegment, { backgroundColor: '#A855F7' }]} />
        <View style={[styles.ruleSegment, { backgroundColor: GAMING_COLORS.oBlue }]} />
      </View>
      {tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginBottom: 4,
  },
  wordmark: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
    textTransform: 'uppercase',
  },
  wordmarkCompact: {
    fontSize: 22,
    letterSpacing: 3.5,
  },
  tic: {
    color: '#FFFFFF',
  },
  tac: {
    color: GAMING_COLORS.xRed,
  },
  toe: {
    color: GAMING_COLORS.oBlue,
  },
  rule: {
    width: 44,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    flexDirection: 'row',
    marginTop: 6,
    marginBottom: 6,
  },
  ruleSegment: {
    flex: 1,
    height: '100%',
  },
  tagline: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2.5,
    textTransform: 'uppercase',
    color: GAMING_COLORS.muted42,
  },
});
