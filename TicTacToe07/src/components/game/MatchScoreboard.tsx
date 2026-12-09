import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { GAMING_COLORS } from '../../theme/theme';
import { GamePlayer, QuickCommentEvent, SeriesState } from '../../types/models';
import { avatarEmoji } from '../common/ui';

interface MatchScoreboardProps {
  series: SeriesState;
  activeComment: QuickCommentEvent | null;
}

const SpeechBubble = React.memo(function SpeechBubbleView({
  text,
  accentColor,
}: {
  text: string;
  accentColor: string;
}): React.JSX.Element {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    anim.setValue(0);
    Animated.spring(anim, {
      toValue: 1,
      tension: 180,
      friction: 10,
      useNativeDriver: true,
    }).start();
  }, [text, anim]);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] });
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });

  return (
    <Animated.View
      style={[
        styles.bubble,
        { borderColor: accentColor, opacity: anim, transform: [{ scale }, { translateY }] },
      ]}>
      <Text style={styles.bubbleText} numberOfLines={2}>
        {text}
      </Text>
    </Animated.View>
  );
});

const ScoreColumn = React.memo(function ScoreColumnView({
  player,
  score,
  markColor,
  markGlyph,
  isCurrentTurn,
  commentText,
}: {
  player: GamePlayer;
  score: number;
  markColor: string;
  markGlyph: '✕' | '○';
  isCurrentTurn: boolean;
  commentText: string | null;
}): React.JSX.Element {
  const scoreScale = useRef(new Animated.Value(1)).current;
  const prevScore = useRef(score);

  useEffect(() => {
    if (score !== prevScore.current) {
      prevScore.current = score;
      scoreScale.setValue(1.38);
      Animated.spring(scoreScale, {
        toValue: 1,
        tension: 200,
        friction: 6,
        useNativeDriver: true,
      }).start();
    }
  }, [score, scoreScale]);

  return (
    <View style={styles.col}>
      {commentText ? (
        <View style={styles.bubbleAnchor}>
          <SpeechBubble text={commentText} accentColor={markColor} />
        </View>
      ) : null}

      <View style={styles.playerHeader}>
        {player.photoUrl ? (
          <Image source={{ uri: player.photoUrl }} style={[styles.avatarImg, isCurrentTurn && { borderColor: markColor, borderWidth: 1.5 }]} />
        ) : (
          <View style={[styles.avatarOrb, { backgroundColor: player.avatarColor ?? 'rgba(255,255,255,0.08)' }, isCurrentTurn && { borderColor: markColor, borderWidth: 1.5 }]}>
            <Text style={styles.avatarText}>{player.avatarEmoji ?? avatarEmoji(player.avatarId)}</Text>
          </View>
        )}
        <View
          style={[
            styles.markBadge,
            {
              borderColor: markColor,
              backgroundColor: markColor === GAMING_COLORS.xRed ? 'rgba(255,59,92,0.14)' : 'rgba(56,189,248,0.14)',
            },
          ]}>
          <Text style={[styles.markGlyph, { color: markColor }]}>{markGlyph}</Text>
        </View>
      </View>

      <View style={styles.nameRow}>
        <Text style={styles.playerName} numberOfLines={1} ellipsizeMode="tail">
          {player.name}
        </Text>
      </View>

      <Animated.Text
        style={[
          styles.scoreNum,
          { color: markColor, transform: [{ scale: scoreScale }] },
        ]}>
        {score}
      </Animated.Text>
    </View>
  );
});

export const MatchScoreboard = React.memo(function MatchScoreboardView({
  series,
  activeComment,
}: MatchScoreboardProps): React.JSX.Element {
  const aIsX = series.playerX.id === series.playerA.id;
  const aGlyph: '✕' | '○' = aIsX ? '✕' : '○';
  const bGlyph: '✕' | '○' = aIsX ? '○' : '✕';

  const aComment = activeComment?.senderId === series.playerA.id ? activeComment.text : null;
  const bComment = activeComment?.senderId === series.playerB.id ? activeComment.text : null;

  return (
    <View style={styles.panel}>
      <View pointerEvents="none" style={styles.topFade} />
      <View pointerEvents="none" style={styles.innerHighlight} />

      <View style={styles.columns}>
        <ScoreColumn
          player={series.playerA}
          score={series.playerAWins}
          markColor={GAMING_COLORS.xRed}
          markGlyph={aGlyph}
          isCurrentTurn={!series.completed && series.playerX.id === series.playerA.id}
          commentText={aComment}
        />

        <View style={styles.centerCol}>
          <Text style={styles.drawsLabel}>DRAWS</Text>
          <Text style={styles.drawsNum}>{series.draws}</Text>
          <Text style={styles.roundSub}>
            R{Math.min(series.round, series.maxRounds)}/{series.maxRounds}
          </Text>
        </View>

        <ScoreColumn
          player={series.playerB}
          score={series.playerBWins}
          markColor={GAMING_COLORS.oBlue}
          markGlyph={bGlyph}
          isCurrentTurn={!series.completed && series.playerX.id === series.playerB.id}
          commentText={bComment}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  panel: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: GAMING_COLORS.glassBorder,
    backgroundColor: GAMING_COLORS.glassBg,
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: 'visible',
    position: 'relative',
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 28,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  innerHighlight: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: GAMING_COLORS.glassHighlight,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  col: {
    flex: 1,
    alignItems: 'center',
    position: 'relative',
  },
  centerCol: {
    width: 70,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 6,
  },
  playerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  avatarImg: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  avatarOrb: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  avatarText: {
    fontSize: 17,
  },
  markBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markGlyph: {
    fontSize: 13,
    fontWeight: '900',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
  },
  playerName: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 92,
  },
  scoreNum: {
    fontSize: 24,
    fontWeight: '900',
    marginTop: 2,
  },
  drawsLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.45)',
  },
  drawsNum: {
    fontSize: 18,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.82)',
    marginTop: 2,
  },
  roundSub: {
    fontSize: 10,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.38)',
    marginTop: 2,
  },
  bubbleAnchor: {
    position: 'absolute',
    top: -42,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 30,
  },
  bubble: {
    backgroundColor: 'rgba(14, 16, 26, 0.96)',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 148,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 10,
  },
  bubbleText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
