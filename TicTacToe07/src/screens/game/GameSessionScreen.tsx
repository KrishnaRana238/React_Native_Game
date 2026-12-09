import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet, View, Vibration } from 'react-native';
import { AppButton, BackHeader, Card, Label, Screen } from '../../components/common/ui';
import { BrandHeader, formatTagline } from '../../components/common/BrandHeader';
import { GameBoard } from '../../components/game/GameBoard';
import { MatchResultCard } from '../../components/game/MatchResultCard';
import { MatchScoreboard } from '../../components/game/MatchScoreboard';
import { TurnBar } from '../../components/game/TurnBar';
import { WinCelebration } from '../../components/game/WinCelebration';
import { chooseAiMove } from '../../features/ai/engine';
import { createSeries, recordRound, startNextRound } from '../../features/game/series';
import { emptyBoard, inspectBoard, placeMark } from '../../features/game/rules';
import { useApp } from '../../context/AppContext';
import {
  BoardCell,
  GamePlayer,
  GameSessionConfig,
  MatchCompletion,
  MatchResult,
  PlayerMark,
  RoundResult,
  SeriesState,
  ThemeId,
} from '../../types/models';

interface RoundSummary {
  result: RoundResult;
  series: SeriesState;
  playersForRound: { x: GamePlayer; o: GamePlayer };
  completed: boolean;
}

export function GameSessionScreen({
  config,
  theme,
  onMenu,
  onNewMatch,
}: {
  config: GameSessionConfig;
  theme: ThemeId;
  onMenu: () => void;
  onNewMatch: () => void;
}): React.JSX.Element {
  const { settings, cosmetics, completeMatch } = useApp();
  const initialSeries = useMemo(() => createSeries(config.playerX, config.playerO, config.format), [config]);
  const [board, setBoard] = useState<BoardCell[]>(emptyBoard);
  const boardRef = useRef<BoardCell[]>(emptyBoard());
  const [turn, setTurn] = useState<PlayerMark>('X');
  const turnRef = useRef<PlayerMark>('X');
  const [series, setSeries] = useState<SeriesState>(initialSeries);
  const seriesRef = useRef(initialSeries);
  const [roundSummary, setRoundSummary] = useState<RoundSummary | null>(null);
  const roundSummaryRef = useRef<RoundSummary | null>(null);
  const completionRecorded = useRef(false);
  const hasTrailed = useRef(false);

  const currentPlayer = turn === 'X' ? series.playerX : series.playerO;
  const isAiTurn = config.mode === 'ai' && currentPlayer.id === config.playerO.id;

  const resetBoardForNextRound = useCallback(() => {
    const nextSeries = startNextRound(seriesRef.current);
    if (nextSeries.completed) { return; }
    const freshBoard = emptyBoard();
    seriesRef.current = nextSeries;
    boardRef.current = freshBoard;
    turnRef.current = 'X';
    roundSummaryRef.current = null;
    setSeries(nextSeries);
    setBoard(freshBoard);
    setTurn('X');
    setRoundSummary(null);
  }, []);

  const replaySeries = useCallback(() => {
    const freshSeries = createSeries(config.playerX, config.playerO, config.format);
    const freshBoard = emptyBoard();
    seriesRef.current = freshSeries;
    boardRef.current = freshBoard;
    turnRef.current = 'X';
    roundSummaryRef.current = null;
    completionRecorded.current = false;
    hasTrailed.current = false;
    setSeries(freshSeries);
    setBoard(freshBoard);
    setTurn('X');
    setRoundSummary(null);
  }, [config]);

  const playAt = useCallback(
    (index: number, expectedTurn: PlayerMark) => {
      if (roundSummaryRef.current || turnRef.current !== expectedTurn) { return; }
      const mark = turnRef.current;
      const previousSeries = seriesRef.current;
      const playersForRound = { x: previousSeries.playerX, o: previousSeries.playerO };
      const nextBoard = placeMark(boardRef.current, index, mark);
      if (!nextBoard) { return; }

      boardRef.current = nextBoard;
      setBoard(nextBoard);
      if (settings.hapticsEnabled) { Vibration.vibrate(12); }

      const result = inspectBoard(nextBoard);
      if (result.status === 'playing') {
        const nextTurn = mark === 'X' ? 'O' : 'X';
        turnRef.current = nextTurn;
        setTurn(nextTurn);
        return;
      }

      const matchResult: MatchResult =
        result.status === 'draw' ? 'draw' : result.winner === 'X' ? 'win' : 'loss';
      const wasBehind = previousSeries.playerAWins < previousSeries.playerBWins || hasTrailed.current;
      const nextSeries = recordRound(previousSeries, matchResult);
      if (nextSeries.playerAWins < nextSeries.playerBWins) { hasTrailed.current = true; }
      seriesRef.current = nextSeries;

      const summary: RoundSummary = {
        result,
        series: nextSeries,
        playersForRound,
        completed: nextSeries.completed,
      };
      roundSummaryRef.current = summary;
      setSeries(nextSeries);
      setRoundSummary(summary);

      if (result.status === 'won' && settings.hapticsEnabled) {
        Vibration.vibrate([0, 25, 50, 25]);
      }

      if (nextSeries.completed && !completionRecorded.current) {
        completionRecorded.current = true;
        const finalResult: MatchResult =
          nextSeries.status === 'draw'
            ? 'draw'
            : nextSeries.winnerId === nextSeries.playerA.id
              ? 'win'
              : 'loss';
        const completion: MatchCompletion = {
          result: finalResult,
          mode: config.mode,
          format: config.format,
          aiDifficulty: config.aiProfile?.difficulty,
          comeback: finalResult === 'win' && wasBehind,
          finalScore: {
            playerA: nextSeries.playerAWins,
            playerB: nextSeries.playerBWins,
            draws: nextSeries.draws,
          },
        };
        void completeMatch(completion);
      }
    },
    [settings.hapticsEnabled, config, completeMatch],
  );

  useEffect(() => {
    if (!isAiTurn || roundSummary || !config.aiProfile) { return; }
    const timer = setTimeout(() => {
      const aiMark = turnRef.current;
      const index = chooseAiMove(boardRef.current, config.aiProfile!, aiMark);
      if (index !== null) { playAt(index, aiMark); }
    }, config.aiProfile.reactionDelayMs);
    return () => clearTimeout(timer);
  }, [config.aiProfile, isAiTurn, roundSummary, board, turn, playAt]);

  const shareResult = useCallback(async () => {
    if (!roundSummary) { return; }
    const finalSeries = roundSummary.series;
    const winner =
      finalSeries.winnerId === finalSeries.playerA.id
        ? finalSeries.playerA
        : finalSeries.winnerId === finalSeries.playerB.id
          ? finalSeries.playerB
          : null;
    const champion = winner ? `${winner.name} won` : 'It was a draw';
    const formatName =
      config.format === 'single' ? 'Best of 1' : config.format === 'bestOf3' ? 'Best of 3' : 'Best of 5';
    const message = `Tic Tac Toe · ${champion}\n${finalSeries.playerA.name} ${finalSeries.playerAWins} — ${finalSeries.playerBWins} ${finalSeries.playerB.name} · ${formatName}\n${new Date().toLocaleDateString()}`;
    await Share.share({ message, title: 'Tic Tac Toe match result' });
  }, [roundSummary, config.format]);

  const roundWinner =
    roundSummary?.result.winner === 'X'
      ? roundSummary.playersForRound.x
      : roundSummary?.result.winner === 'O'
        ? roundSummary.playersForRound.o
        : null;

  const turnLabel = roundSummary?.completed
    ? series.status === 'draw'
      ? 'SERIES DRAW'
      : 'MATCH COMPLETE'
    : roundSummary
      ? roundWinner
        ? `${roundWinner.name} WON ROUND`
        : 'ROUND DRAWN'
      : isAiTurn
        ? 'OPPONENT IS THINKING...'
        : `${currentPlayer.name}'S TURN`;

  // Celebration ONLY triggers if the series itself has an actual winner (never on a series draw!)
  const showCelebration = Boolean(
    roundSummary?.completed && roundSummary.series.status === 'won' && roundSummary.series.winnerId !== null,
  );

  return (
    <Screen
      theme={theme}
      overlay={showCelebration ? <WinCelebration effect={cosmetics.victoryEffect} /> : undefined}>
      <BackHeader
        theme={theme}
        title={config.mode === 'passAndPlay' ? 'Pass & Play' : 'Game'}
        onBack={onMenu}
      />

      <BrandHeader tagline={formatTagline(config.format)} compact />

      <MatchScoreboard series={series} activeComment={null} />

      <TurnBar
        turn={turn}
        label={turnLabel}
        streakCount={series.winStreakCount}
        isGameOver={Boolean(roundSummary)}
      />

      <GameBoard
        theme={theme}
        board={board}
        turn={turn}
        disabled={Boolean(roundSummary) || isAiTurn}
        winningLine={roundSummary?.result.winningLine ?? null}
        markStyle={cosmetics.markStyle}
        onMove={index => playAt(index, turn)}
      />

      {roundSummary ? (
        !roundSummary.completed ? (
          <Card theme={theme}>
            <Label theme={theme}>
              {roundWinner ? `${roundWinner.name} won Round ${series.completedRounds}` : `Round ${series.completedRounds} drawn`}
            </Label>
            <Label theme={theme} muted>
              {series.playerA.name} {series.playerAWins} — {series.playerBWins} {series.playerB.name} · Draws {series.draws}
            </Label>
            <AppButton theme={theme} label="Continue to next round" onPress={resetBoardForNextRound} />
          </Card>
        ) : (
          <View style={styles.resultWrap}>
            <MatchResultCard
              theme={theme}
              mode={config.mode}
              series={roundSummary.series}
              onPlayAgain={replaySeries}
              onReturnMenu={onMenu}
              onShare={() => { void shareResult(); }}
            />
            <AppButton theme={theme} label="Change Players / Setup" secondary onPress={onNewMatch} />
          </View>
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  resultWrap: {
    gap: 8,
  },
});
