import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Share, StyleSheet, Text, Vibration, View } from 'react-native';
import { AppButton, BackHeader, Card, Label, Screen } from '../../components/common/ui';
import { BrandHeader, formatTagline } from '../../components/common/BrandHeader';
import { GameBoard } from '../../components/game/GameBoard';
import { MatchResultCard } from '../../components/game/MatchResultCard';
import { MatchScoreboard } from '../../components/game/MatchScoreboard';
import { QuickCommentBar } from '../../components/game/QuickCommentBar';
import { TurnBar } from '../../components/game/TurnBar';
import { WinCelebration } from '../../components/game/WinCelebration';
import { useApp } from '../../context/AppContext';
import { MultiplayerSocket, multiplayerApi } from '../../services/multiplayer/client';
import { GAMING_COLORS } from '../../theme/theme';
import {
  MatchCompletion,
  MatchResult,
  MultiplayerMatchSnapshot,
  QuickCommentEvent,
  ThemeId,
} from '../../types/models';

export function MultiplayerGameScreen({
  initialMatch,
  theme,
  onMenu,
}: {
  initialMatch: MultiplayerMatchSnapshot;
  theme: ThemeId;
  onMenu: () => void;
}): React.JSX.Element {
  const { profile, settings, cosmetics, completeMatch } = useApp();
  const [match, setMatch] = useState<MultiplayerMatchSnapshot>(initialMatch);
  const [wsConnected, setWsConnected] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [activeComment, setActiveComment] = useState<QuickCommentEvent | null>(null);
  const [commentCooldown, setCommentCooldown] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const matchIdRef = useRef(match.matchId);
  matchIdRef.current = match.matchId;
  const seenCommentIds = useRef(new Set<string>());
  const commentClearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordedMatches = useRef(new Set<string>());
  const socketRef = useRef<MultiplayerSocket | null>(null);

  const myUid = profile?.id ?? '';

  const showBubble = useCallback((comment: QuickCommentEvent) => {
    if (seenCommentIds.current.has(comment.eventId)) { return; }
    seenCommentIds.current.add(comment.eventId);
    setActiveComment(comment);
    if (commentClearTimer.current) { clearTimeout(commentClearTimer.current); }
    commentClearTimer.current = setTimeout(() => {
      setActiveComment(null);
    }, 2800);
  }, []);

  const syncMatch = useCallback(async () => {
    try {
      const res = await multiplayerApi.getMatch(profileRef.current, matchIdRef.current);
      setMatch(res.match);
    } catch {
      // Ignore transient poll errors; socket will reconnect
    }
  }, []);

  // Record match completion once per matchId when series completes
  useEffect(() => {
    if (!match.series.completed || recordedMatches.current.has(match.matchId)) {
      return;
    }
    recordedMatches.current.add(match.matchId);

    const amPlayerA = match.series.playerA.id === myUid;
    let myResult: MatchResult = 'draw';
    if (match.series.status === 'won' && match.series.winnerId) {
      myResult = match.series.winnerId === myUid ? 'win' : 'loss';
    }
    const myWins = amPlayerA ? match.series.playerAWins : match.series.playerBWins;
    const oppWins = amPlayerA ? match.series.playerBWins : match.series.playerAWins;

    const completion: MatchCompletion = {
      result: myResult,
      mode: match.source === 'friend' ? 'friend' : 'online',
      format: match.format,
      comeback: myResult === 'win' && oppWins > 0,
      finalScore: {
        playerA: myWins,
        playerB: oppWins,
        draws: match.series.draws,
      },
    };
    void completeMatch(completion);
  }, [match, myUid, completeMatch]);

  // WebSocket real-time subscription + foreground AppState resync
  useEffect(() => {
    const socket = new MultiplayerSocket({
      getProfile: () => profileRef.current,
      onStatus: connected => setWsConnected(connected),
      onEvent: event => {
        if (event.type === 'match_state' && event.match.matchId === matchIdRef.current) {
          setMatch(event.match);
          if (event.match.lastComment) {
            showBubble(event.match.lastComment);
          }
        } else if (event.type === 'comment_received' && event.matchId === matchIdRef.current) {
          showBubble(event.comment);
        } else if (event.type === 'rematch_created' && event.previousMatchId === matchIdRef.current) {
          setStatusNotice(null);
          setMatch(event.match);
        } else if (event.type === 'opponent_left' && event.matchId === matchIdRef.current) {
          setStatusNotice('Opponent left the match.');
        } else if (event.type === 'action_error') {
          setStatusNotice(event.message);
        }
      },
    });
    socketRef.current = socket;
    socket.connect();

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void syncMatch();
      }
    });

    // Lightweight fallback poll only while WS is disconnected
    const poll = setInterval(() => {
      void syncMatch();
    }, 5000);

    return () => {
      sub.remove();
      clearInterval(poll);
      if (commentClearTimer.current) { clearTimeout(commentClearTimer.current); }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [showBubble, syncMatch]);

  const activePlayer = match.turn === 'X' ? match.series.playerX : match.series.playerO;
  const isMyTurn = !match.roundSummary && !match.series.completed && activePlayer.id === myUid;

  const handleMove = useCallback(
    async (index: number) => {
      if (!isMyTurn || busyAction) { return; }
      if (settings.hapticsEnabled) { Vibration.vibrate(12); }
      setStatusNotice(null);

      const sentViaWs = socketRef.current?.send({
        type: 'make_move',
        matchId: match.matchId,
        index,
      });
      if (!sentViaWs) {
        setBusyAction(true);
        try {
          const res = await multiplayerApi.makeMove(profile, match.matchId, index);
          setMatch(res.match);
        } catch (err) {
          setStatusNotice(err instanceof Error ? err.message : 'Move failed.');
        } finally {
          setBusyAction(false);
        }
      }
    },
    [isMyTurn, busyAction, settings.hapticsEnabled, match.matchId, profile],
  );

  const handleNextRound = useCallback(async () => {
    setBusyAction(true);
    try {
      const res = await multiplayerApi.nextRound(profile, match.matchId);
      setMatch(res.match);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Could not advance round.');
    } finally {
      setBusyAction(false);
    }
  }, [profile, match.matchId]);

  const handleRematch = useCallback(async () => {
    setBusyAction(true);
    try {
      const res = await multiplayerApi.requestRematch(profile, match.matchId);
      if (res.newMatch) {
        setStatusNotice(null);
        setMatch(res.newMatch);
      } else {
        setMatch(res.match);
      }
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Rematch request failed.');
    } finally {
      setBusyAction(false);
    }
  }, [profile, match.matchId]);

  const handleComment = useCallback(
    async (commentId: string) => {
      if (commentCooldown) { return; }
      setCommentCooldown(true);
      setTimeout(() => setCommentCooldown(false), 2100);

      const sentViaWs = socketRef.current?.send({
        type: 'send_comment',
        matchId: match.matchId,
        commentId,
      });
      if (!sentViaWs) {
        try {
          const res = await multiplayerApi.sendComment(profile, match.matchId, commentId);
          showBubble(res.comment);
        } catch {
          // Ignore rate limit errors
        }
      }
    },
    [commentCooldown, match.matchId, profile, showBubble],
  );

  const handleLeave = useCallback(() => {
    void multiplayerApi.leaveMatch(profile, match.matchId).catch(() => undefined);
    onMenu();
  }, [profile, match.matchId, onMenu]);

  const handleShare = useCallback(async () => {
    const winner =
      match.series.winnerId === match.series.playerA.id
        ? match.series.playerA
        : match.series.winnerId === match.series.playerB.id
          ? match.series.playerB
          : null;
    const headline = winner ? `${winner.name} won` : 'Series draw';
    await Share.share({
      message: `Tic Tac Toe (${formatTagline(match.format)}) · ${headline}\n${match.series.playerA.name} ${match.series.playerAWins} — ${match.series.playerBWins} ${match.series.playerB.name}`,
      title: 'Tic Tac Toe match result',
    });
  }, [match]);

  const roundSummary = match.roundSummary;
  const roundWinner =
    roundSummary?.result.winner === 'X'
      ? roundSummary.playersForRound.x
      : roundSummary?.result.winner === 'O'
        ? roundSummary.playersForRound.o
        : null;

  const turnLabel = roundSummary?.completed
    ? match.series.status === 'draw'
      ? 'SERIES DRAW'
      : 'MATCH COMPLETE'
    : roundSummary
      ? roundWinner
        ? `${roundWinner.name} WON ROUND`
        : 'ROUND DRAWN'
      : isMyTurn
        ? 'YOUR TURN'
        : 'OPPONENT IS THINKING...';

  const showCelebration = Boolean(
    roundSummary?.completed &&
      match.series.status === 'won' &&
      match.series.winnerId !== null,
  );

  const iAmReadyNext = match.readyForNextRound.includes(myUid);
  const iRequestedRematch = match.rematchRequestedBy.includes(myUid);

  return (
    <Screen
      theme={theme}
      overlay={showCelebration ? <WinCelebration effect={cosmetics.victoryEffect} /> : undefined}>
      <BackHeader
        theme={theme}
        title={match.source === 'friend' ? 'Play With Friend' : 'Play Online'}
        onBack={handleLeave}
      />

      <View style={styles.topMetaRow}>
        <BrandHeader tagline={formatTagline(match.format)} compact />
        <View style={styles.connPill}>
          <View style={[styles.connDot, { backgroundColor: wsConnected ? GAMING_COLORS.neonGreen : GAMING_COLORS.gold }]} />
          <Text style={styles.connText}>{wsConnected ? 'LIVE' : 'SYNCING'}</Text>
        </View>
      </View>

      <MatchScoreboard series={match.series} activeComment={activeComment} />

      <TurnBar
        turn={match.turn}
        label={turnLabel}
        streakCount={match.series.winStreakCount}
        isGameOver={Boolean(roundSummary)}
      />

      {statusNotice ? <Text style={styles.notice}>{statusNotice}</Text> : null}

      <GameBoard
        theme={theme}
        board={match.board}
        turn={match.turn}
        disabled={!isMyTurn || Boolean(roundSummary) || busyAction}
        winningLine={roundSummary?.result.winningLine ?? null}
        markStyle={cosmetics.markStyle}
        onMove={index => { void handleMove(index); }}
      />

      {/* Preset Quick Comments (Online & Friend modes) */}
      {!roundSummary?.completed ? (
        <QuickCommentBar
          cooldownActive={commentCooldown}
          onSelect={commentId => { void handleComment(commentId); }}
        />
      ) : null}

      {roundSummary ? (
        !roundSummary.completed ? (
          <Card theme={theme}>
            <Label theme={theme}>
              {roundWinner
                ? `${roundWinner.name} won Round ${match.series.completedRounds}`
                : `Round ${match.series.completedRounds} drawn`}
            </Label>
            <Label theme={theme} muted>
              {match.series.playerA.name} {match.series.playerAWins} — {match.series.playerBWins}{' '}
              {match.series.playerB.name} · Draws {match.series.draws}
            </Label>
            <AppButton
              theme={theme}
              label={iAmReadyNext && !match.isBotMatch ? 'Waiting for opponent...' : 'Continue to next round'}
              disabled={iAmReadyNext && !match.isBotMatch}
              onPress={() => { void handleNextRound(); }}
            />
          </Card>
        ) : (
          <MatchResultCard
            theme={theme}
            mode={match.source === 'friend' ? 'friend' : 'online'}
            series={match.series}
            currentUserId={myUid}
            rematchStatusText={
              iRequestedRematch && !match.isBotMatch ? 'Rematch requested — waiting for opponent...' : null
            }
            onPlayAgain={() => { void handleRematch(); }}
            onReturnMenu={handleLeave}
            onShare={() => { void handleShare(); }}
          />
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topMetaRow: {
    alignItems: 'center',
    position: 'relative',
  },
  connPill: {
    position: 'absolute',
    right: 0,
    top: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(18,20,30,0.85)',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  connDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  connText: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  notice: {
    color: GAMING_COLORS.xRed,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
});
