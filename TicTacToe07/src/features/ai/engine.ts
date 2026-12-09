import { AiOpponentProfile, BoardCell, PlayerMark } from '../../types/models';
import { WIN_LINES } from '../game/rules';

const other = (mark: PlayerMark): PlayerMark => mark === 'X' ? 'O' : 'X';
const available = (board: readonly BoardCell[]): number[] => board.flatMap((cell, index) => cell === null ? [index] : []);

function immediateMove(board: readonly BoardCell[], mark: PlayerMark): number | null {
  for (const index of available(board)) {
    const copy = [...board]; copy[index] = mark;
    if (WIN_LINES.some(([a, b, c]) => copy[a] !== null && copy[a] === copy[b] && copy[b] === copy[c])) { return index; }
  }
  return null;
}

function winnerOnBoard(board: readonly BoardCell[]): PlayerMark | null {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) { return board[a]; }
  }
  return null;
}

function minimax(board: BoardCell[], turn: PlayerMark, ai: PlayerMark): number {
  const winner = winnerOnBoard(board);
  if (winner) { return winner === ai ? 1 : -1; }
  const moves = available(board);
  if (moves.length === 0) { return 0; }
  let best = turn === ai ? -2 : 2;
  for (const index of moves) {
    board[index] = turn;
    const value = minimax(board, other(turn), ai);
    board[index] = null;
    best = turn === ai ? Math.max(best, value) : Math.min(best, value);
  }
  return best;
}

export function chooseAiMove(board: readonly BoardCell[], profile: AiOpponentProfile, mark: PlayerMark, random: () => number = Math.random): number | null {
  const legal = available(board);
  if (legal.length === 0) { return null; }
  if (profile.strategy.useMinimax) {
    let bestIndex = legal[0]; let bestScore = -2;
    for (const index of legal) {
      const copy = [...board]; copy[index] = mark;
      const score = minimax(copy, other(mark), mark);
      if (score > bestScore) { bestScore = score; bestIndex = index; }
    }
    return bestIndex;
  }

  if (random() <= profile.strategy.tacticalAccuracy) {
    const winning = immediateMove(board, mark);
    if (winning !== null) { return winning; }
    const blocking = immediateMove(board, other(mark));
    if (blocking !== null) { return blocking; }
  }

  const preferred = profile.personality === 'aggressive'
    ? [...legal].sort((a, b) => (a === 4 ? -1 : 0) - (b === 4 ? -1 : 0))
    : profile.strategy.prefersCorners ? legal.filter(index => [0, 2, 6, 8].includes(index)) : legal;
  const candidates = preferred.length ? preferred : legal;
  return candidates[Math.floor(random() * candidates.length)] ?? legal[0];
}
