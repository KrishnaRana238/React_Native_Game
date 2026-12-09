import { BoardCell, PlayerMark, RoundResult } from '../../types/models';

export const WIN_LINES: readonly (readonly number[])[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6],
  [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];

export const emptyBoard = (): BoardCell[] => Array<BoardCell>(9).fill(null);

export function inspectBoard(board: readonly BoardCell[]): RoundResult {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
      return { status: 'won', winner: board[a] as PlayerMark, winningLine: line, board };
    }
  }
  return board.every(cell => cell !== null)
    ? { status: 'draw', winner: null, winningLine: null, board }
    : { status: 'playing', winner: null, winningLine: null, board };
}

export function placeMark(board: readonly BoardCell[], index: number, mark: PlayerMark): BoardCell[] | null {
  if (!Number.isInteger(index) || index < 0 || index > 8 || board[index] !== null || inspectBoard(board).status !== 'playing') {
    return null;
  }
  const next = [...board];
  next[index] = mark;
  return next;
}
