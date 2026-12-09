import { chooseAiMove } from '../src/features/ai/engine';
import { AI_PROFILES } from '../src/features/ai/profiles';
import { QUICK_COMMENTS, QUICK_COMMENT_MAP } from '../src/features/game/comments';
import { emptyBoard, inspectBoard, placeMark, WIN_LINES } from '../src/features/game/rules';
import { createSeries, recordRound, resolveSeriesWinner, startNextRound } from '../src/features/game/series';
import { emptyStatistics, recordCompletedMatch } from '../src/features/statistics/service';
import { parseRoomInviteLink } from '../src/navigation/deepLinks';
import { GamePlayer, MatchFormat, MatchResult, SeriesState } from '../src/types/models';

const playerA: GamePlayer = { id: 'a', name: 'Alex', avatarId: 'comet', mark: 'X' };
const playerB: GamePlayer = { id: 'b', name: 'Sam', avatarId: 'owl', mark: 'O' };

function newSeries(format: MatchFormat): SeriesState {
  return createSeries(playerA, playerB, format);
}

function playRound(series: SeriesState, result: MatchResult): SeriesState {
  return recordRound(series, result);
}

/** Plays rounds where winner is 'a' | 'b' | 'draw', accounting for alternating X/O marks. */
function playSeriesSequence(format: MatchFormat, outcomes: readonly ('a' | 'b' | 'draw')[]): SeriesState {
  let series = newSeries(format);
  for (const outcome of outcomes) {
    if (series.completed) { break; }
    let roundResult: MatchResult = 'draw';
    if (outcome === 'a') {
      roundResult = series.playerX.id === 'a' ? 'win' : 'loss';
    } else if (outcome === 'b') {
      roundResult = series.playerX.id === 'b' ? 'win' : 'loss';
    }
    series = recordRound(series, roundResult);
    if (!series.completed) {
      series = startNextRound(series);
    }
  }
  return series;
}

describe('game rules', () => {
  it('recognizes every winning line and blocks moves after a win', () => {
    WIN_LINES.forEach(line => {
      const board = emptyBoard();
      line.forEach(index => { board[index] = 'X'; });
      expect(inspectBoard(board)).toMatchObject({ status: 'won', winner: 'X', winningLine: line });
      expect(placeMark(board, 8, 'O')).toBeNull();
    });
  });

  it('detects draws and rejects invalid or occupied moves', () => {
    const board = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'] as const;
    expect(inspectBoard(board).status).toBe('draw');
    expect(placeMark(board, 8, 'O')).toBeNull();
    expect(placeMark(emptyBoard(), -1, 'X')).toBeNull();
  });
});

describe('series rules — Best of 1, Best of 3, and Best of 5', () => {
  it('Best of 1: Player 1 win, Player 2 win, and draw never award a winner on draw', () => {
    const p1 = playSeriesSequence('single', ['a']);
    expect(p1).toMatchObject({ completed: true, status: 'won', winnerId: 'a', playerAWins: 1, playerBWins: 0, draws: 0 });

    const p2 = playSeriesSequence('single', ['b']);
    expect(p2).toMatchObject({ completed: true, status: 'won', winnerId: 'b', playerAWins: 0, playerBWins: 1, draws: 0 });

    const drawn = playSeriesSequence('single', ['draw']);
    expect(drawn).toMatchObject({ completed: true, status: 'draw', winnerId: null, playerAWins: 0, playerBWins: 0, draws: 1, winStreakCount: 0 });
  });

  it('Best of 3: handles early clinch (2-0), alternating wins (2-1), and draws properly', () => {
    // Consecutive wins (2-0) stops early at 2 rounds
    const early = playSeriesSequence('bestOf3', ['a', 'a', 'b']);
    expect(early).toMatchObject({ completed: true, status: 'won', winnerId: 'a', playerAWins: 2, playerBWins: 0, completedRounds: 2, winStreakCount: 2 });

    // 2 wins + 1 draw -> Player 1 wins
    const withDraw = playSeriesSequence('bestOf3', ['a', 'draw', 'a']);
    expect(withDraw).toMatchObject({ completed: true, status: 'won', winnerId: 'a', playerAWins: 2, playerBWins: 0, draws: 1, completedRounds: 3 });

    // 0 wins + 2 Player B wins + 1 draw -> Player 2 wins
    const p2WithDraw = playSeriesSequence('bestOf3', ['draw', 'b', 'b']);
    expect(p2WithDraw).toMatchObject({ completed: true, status: 'won', winnerId: 'b', playerAWins: 0, playerBWins: 2, draws: 1, completedRounds: 3 });

    // 1-1-1 (draw in first round, alternating wins) -> Series draw even though B won last round!
    const equalWithLastWinnerB = playSeriesSequence('bestOf3', ['draw', 'a', 'b']);
    expect(equalWithLastWinnerB).toMatchObject({ completed: true, status: 'draw', winnerId: null, playerAWins: 1, playerBWins: 1, draws: 1, completedRounds: 3 });

    // 1-1-1 (draw in final round) -> Series draw even though B won round 2!
    const drawInFinalRound = playSeriesSequence('bestOf3', ['a', 'b', 'draw']);
    expect(drawInFinalRound).toMatchObject({ completed: true, status: 'draw', winnerId: null, playerAWins: 1, playerBWins: 1, draws: 1, completedRounds: 3, winStreakCount: 0 });

    // 1 win + 2 draws -> Player 1 leads 1-0, wins series after 3 rounds
    const oneWinTwoDraws = playSeriesSequence('bestOf3', ['a', 'draw', 'draw']);
    expect(oneWinTwoDraws).toMatchObject({ completed: true, status: 'won', winnerId: 'a', playerAWins: 1, playerBWins: 0, draws: 2, completedRounds: 3 });
  });

  it('Best of 5: handles early clinch (3 wins), draws, equal wins, and full 5-round outcomes', () => {
    // 3-1-1 -> Player 1 wins
    const p1_3_1_1 = playSeriesSequence('bestOf5', ['a', 'b', 'draw', 'a', 'a']);
    expect(p1_3_1_1).toMatchObject({ completed: true, status: 'won', winnerId: 'a', playerAWins: 3, playerBWins: 1, draws: 1, completedRounds: 5 });

    // 1-3-1 -> Player 2 wins
    const p2_1_3_1 = playSeriesSequence('bestOf5', ['a', 'draw', 'b', 'b', 'b']);
    expect(p2_1_3_1).toMatchObject({ completed: true, status: 'won', winnerId: 'b', playerAWins: 1, playerBWins: 3, draws: 1, completedRounds: 5 });

    // 2-2-1 -> Series draw even though Player 2 won last round
    const tied_2_2_1 = playSeriesSequence('bestOf5', ['a', 'a', 'draw', 'b', 'b']);
    expect(tied_2_2_1).toMatchObject({ completed: true, status: 'draw', winnerId: null, playerAWins: 2, playerBWins: 2, draws: 1, completedRounds: 5 });

    // 2-1-2 -> Player 1 wins after max rounds
    const p1_2_1_2 = playSeriesSequence('bestOf5', ['a', 'draw', 'b', 'a', 'draw']);
    expect(p1_2_1_2).toMatchObject({ completed: true, status: 'won', winnerId: 'a', playerAWins: 2, playerBWins: 1, draws: 2, completedRounds: 5 });

    // Early completion on consecutive 3-0
    const early_3_0 = playSeriesSequence('bestOf5', ['b', 'b', 'b', 'a', 'a']);
    expect(early_3_0).toMatchObject({ completed: true, status: 'won', winnerId: 'b', playerAWins: 0, playerBWins: 3, completedRounds: 3, winStreakCount: 3 });

    // All 5 draws -> Series draw
    const allDraws = playSeriesSequence('bestOf5', ['draw', 'draw', 'draw', 'draw', 'draw']);
    expect(allDraws).toMatchObject({ completed: true, status: 'draw', winnerId: null, playerAWins: 0, playerBWins: 0, draws: 5, completedRounds: 5 });
  });

  it('resolveSeriesWinner matches all specification truth-table cases', () => {
    expect(resolveSeriesWinner(playerA, playerB, 0, 0, 1, 'single')).toMatchObject({ status: 'draw', winnerId: null });
    expect(resolveSeriesWinner(playerA, playerB, 2, 0, 3, 'bestOf3')).toMatchObject({ status: 'won', winnerId: 'a' });
    expect(resolveSeriesWinner(playerA, playerB, 1, 1, 3, 'bestOf3')).toMatchObject({ status: 'draw', winnerId: null });
    expect(resolveSeriesWinner(playerA, playerB, 0, 2, 3, 'bestOf3')).toMatchObject({ status: 'won', winnerId: 'b' });
    expect(resolveSeriesWinner(playerA, playerB, 2, 2, 5, 'bestOf5')).toMatchObject({ status: 'draw', winnerId: null });
    expect(resolveSeriesWinner(playerA, playerB, 3, 1, 5, 'bestOf5')).toMatchObject({ status: 'won', winnerId: 'a' });
    expect(resolveSeriesWinner(playerA, playerB, 1, 3, 5, 'bestOf5')).toMatchObject({ status: 'won', winnerId: 'b' });
    expect(resolveSeriesWinner(playerA, playerB, 2, 1, 5, 'bestOf5')).toMatchObject({ status: 'won', winnerId: 'a' });
  });

  it('does not advance a completed series and resets into a fresh match', () => {
    let completed = playRound(newSeries('bestOf3'), 'win');
    completed = startNextRound(completed);
    completed = playRound(completed, 'loss');
    expect(completed.completed).toBe(true);
    expect(recordRound(completed, 'win')).toBe(completed);
    const fresh = newSeries('bestOf3');
    expect(fresh).toMatchObject({ completedRounds: 0, round: 1, playerAWins: 0, playerBWins: 0, draws: 0, status: 'playing' });
  });
});

describe('statistics and AI', () => {
  it('updates completed-match stats once with draw-aware win percentage', () => {
    let stats = emptyStatistics();
    stats = recordCompletedMatch(stats, { result: 'win', mode: 'ai', format: 'single', comeback: false, finalScore: { playerA: 1, playerB: 0, draws: 0 } });
    stats = recordCompletedMatch(stats, { result: 'draw', mode: 'passAndPlay', format: 'single', comeback: false, finalScore: { playerA: 0, playerB: 0, draws: 1 } });
    expect(stats).toMatchObject({ totalMatches: 2, wins: 1, draws: 1, aiVictories: 1, currentWinStreak: 0, winPercentage: 50 });
  });

  it('has forty profiles and Expert takes a win or blocks a loss', () => {
    expect(AI_PROFILES).toHaveLength(40);
    const expert = AI_PROFILES.find(profile => profile.difficulty === 'Expert')!;
    expect(chooseAiMove(['X', 'X', null, 'O', 'O', null, null, null, null], expert, 'X')).toBe(2);
    expect(chooseAiMove(['O', 'O', null, 'X', null, null, null, null, null], expert, 'X')).toBe(2);
  });
});

describe('deep links and quick comments', () => {
  it('parses room invite deep links without matching OAuth links', () => {
    expect(parseRoomInviteLink('tictactoe07://join/5824')).toBe('5824');
    expect(parseRoomInviteLink('tictactoe07://join?code=0042')).toBe('0042');
    expect(parseRoomInviteLink('tictactoe07://oauth/discord?code=abc')).toBeNull();
    expect(parseRoomInviteLink('tictactoe07://join/123')).toBeNull();
    expect(parseRoomInviteLink(null)).toBeNull();
  });

  it('provides preset quick comments with valid lookup map', () => {
    expect(QUICK_COMMENTS.length).toBeGreaterThanOrEqual(8);
    expect(QUICK_COMMENT_MAP.get('nice_move')?.text).toBe('Nice move!');
  });
});
