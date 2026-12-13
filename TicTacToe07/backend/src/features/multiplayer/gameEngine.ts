export type AvatarId = 'comet' | 'fox' | 'owl' | 'cat' | 'robot' | 'star';
export type PlayerMark = 'X' | 'O';
export type BoardCell = PlayerMark | null;
export type MatchFormat = 'single' | 'bestOf3' | 'bestOf5';
export type MatchResult = 'win' | 'loss' | 'draw';
export type PersonaStyle = 'Aggressive' | 'Tactical' | 'Defensive' | 'Unpredictable' | 'Casual';
export type OpponentDifficulty = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert' | 'Master';

export interface PersonaStrategy {
  style: PersonaStyle;
  skillRating: number;
  winAccuracy: number;
  blockAccuracy: number;
  forkChance: number;
  centerPreference: number;
  cornerPreference: number;
  mistakeRate: number;
}

export interface OpponentPersona {
  id: string;
  username: string;
  handle: string;
  level: number;
  rank: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
  difficulty: OpponentDifficulty;
  strategy: PersonaStrategy;
  temperament: typeof temperaments[number];
  avatarId: AvatarId;
  avatarEmoji: string;
  avatarColor: string;
  minDelayMs: number;
  maxDelayMs: number;
}

const profileNames = [
  'Aarav', 'Elena', 'Shade', 'Maya', 'Dev', 'Noah', 'Zara', 'Leo', 'Nina', 'Kai',
  'Amara', 'Theo', 'Iris', 'Rohan', 'Luna', 'Ezra', 'Anya', 'Milo', 'Sana', 'Arjun',
  'Kavi', 'Sora', 'Neel', 'Vivi',
];
const tags = ['Orbit', 'beats', 'Chai', 'Kite', 'Rush', 'wav', 'Bloom', 'Quest', 'Pixel', 'Mint',
  'Dusk', 'Rift', 'Dash', 'Echo', 'Sketch', 'Haze', 'Volt', 'Sky', 'Blitz', 'Ace',
  'Muse', 'Flux', 'Star', 'Rook'];
const temperaments = ['patient', 'bold', 'quiet', 'playful', 'focused'] as const;
const avatarEmojis = ['🦊', '🦉', '🐱', '🐼', '🐯', '🐸', '🐨', '🦁', '🐵', '🐧', '🐳', '🐲'];
const styles: readonly PersonaStyle[] = ['Casual', 'Aggressive', 'Defensive', 'Tactical', 'Unpredictable'];
const difficulties: readonly OpponentDifficulty[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert', 'Master'];
const ranks: readonly OpponentPersona['rank'][] = ['Bronze', 'Silver', 'Gold', 'Platinum'];
const avatarColors = ['#385B75', '#66517F', '#386B60', '#805448', '#455C91', '#765D38', '#3E7180', '#734B60', '#557243', '#635A86'];

export const OPPONENT_PERSONAS: readonly OpponentPersona[] = Array.from({ length: 120 }, (_, index) => {
  const tier = Math.floor(index / 24);
  const variant = index % 24;
  const style = styles[(index * 3 + Math.floor(index / 5)) % styles.length];
  const skillRating = 550 + tier * 300 + ((variant * 37) % 220);
  const difficulty = difficulties[tier];
  const ratingFactor = tier / 4;
  const first = profileNames[variant];
  const tag = tags[(variant * 7 + tier * 5) % tags.length];
  const username = [first + tag, tag + first, first.toLowerCase() + '_' + tag.toLowerCase(),
    tag.toLowerCase() + (17 + variant * 3), first + tag[0] + (7 + variant * 4)][(variant + tier) % 5];
  const temperament = temperaments[(index * 7 + Math.floor(index / 4)) % temperaments.length];
  return {
    id: `persona_${String(index + 1).padStart(3, '0')}`,
    username,
    temperament,
    handle: `@${username.toLowerCase()}`,
    level: 3 + ((index * 11) % 48),
    rank: ranks[tier === 0 ? 0 : tier === 1 ? 1 : tier === 2 ? 2 : 3],
    difficulty,
    strategy: {
      style,
      skillRating,
      winAccuracy: 0.78 + ratingFactor * 0.21,
      blockAccuracy: 0.57 + ratingFactor * 0.4,
      forkChance: 0.25 + ratingFactor * 0.7,
      centerPreference: 0.3 + ((index * 7) % 60) / 100,
      cornerPreference: 0.3 + ((index * 13) % 60) / 100,
      mistakeRate: 0.29 - ratingFactor * 0.27,
    },
    avatarId: 'star',
    avatarEmoji: avatarEmojis[Math.floor(index / 10)],
    avatarColor: avatarColors[index % 10],
    minDelayMs: 1500 + ((index * 97) % 700),
    maxDelayMs: Math.max(1500 + ((index * 97) % 700), Math.min(3500, 2400 + ((index * 137) % 1101))),
  };
});

export interface GamePlayer {
  id: string;
  name: string;
  avatarId: AvatarId;
  avatarEmoji?: string;
  avatarColor?: string;
  mark: PlayerMark;
  photoUrl?: string;
  handle?: string;
  level?: number;
  rank?: string;
  difficulty?: OpponentDifficulty;
  isBot?: boolean;
  connected?: boolean;
}

export interface RoundResult {
  status: 'playing' | 'won' | 'draw';
  winner: PlayerMark | null;
  winningLine: readonly number[] | null;
  board: readonly BoardCell[];
}

export interface SeriesState {
  format: MatchFormat;
  round: number;
  completedRounds: number;
  maxRounds: number;
  playerAWins: number;
  playerBWins: number;
  draws: number;
  winsToTake: number;
  completed: boolean;
  status: 'playing' | 'won' | 'draw';
  winnerId: string | null;
  currentRoundWinnerId: string | null;
  winStreakPlayerId: string | null;
  winStreakCount: number;
  playerA: GamePlayer;
  playerB: GamePlayer;
  playerX: GamePlayer;
  playerO: GamePlayer;
}

export const WIN_LINES: readonly (readonly number[])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export const QUICK_COMMENTS = new Map<string, string>([
  ['thumbs_up', '👍'],
  ['sweat_smile', '😅'],
  ['clap', '👏'],
  ['nice_move', 'Nice move!'],
  ['your_turn', 'Your turn!'],
  ['that_was_close', 'That was close!'],
  ['think_fast', 'Think fast!'],
  ['interesting_move', 'Interesting move!'],
  ['is_that_your_best', 'Is that your best?'],
  ['watch_this', 'Watch this!'],
  ['not_so_easy', 'Not so easy!'],
  ['making_this_interesting', "You're making this interesting!"],
  ['good_game', 'Good game!'],
  ['well_played', 'Well played!'],
  ['lets_see', "Let's see what you've got!"],
]);

export const emptyBoard = (): BoardCell[] => Array<BoardCell>(9).fill(null);

export const winsRequired = (format: MatchFormat): number =>
  format === 'single' ? 1 : format === 'bestOf3' ? 2 : 3;

export const maxRounds = (format: MatchFormat): number =>
  format === 'single' ? 1 : format === 'bestOf3' ? 3 : 5;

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

export function resolveSeriesWinner(
  playerA: GamePlayer,
  playerB: GamePlayer,
  playerAWins: number,
  playerBWins: number,
  completedRounds: number,
  format: MatchFormat,
): { completed: boolean; status: 'playing' | 'won' | 'draw'; winnerId: string | null } {
  const required = winsRequired(format);
  const limit = maxRounds(format);

  if (playerAWins >= required) {
    return { completed: true, status: 'won', winnerId: playerA.id };
  }
  if (playerBWins >= required) {
    return { completed: true, status: 'won', winnerId: playerB.id };
  }
  if (format === 'single' || completedRounds >= limit) {
    if (playerAWins > playerBWins) {
      return { completed: true, status: 'won', winnerId: playerA.id };
    }
    if (playerBWins > playerAWins) {
      return { completed: true, status: 'won', winnerId: playerB.id };
    }
    return { completed: true, status: 'draw', winnerId: null };
  }
  return { completed: false, status: 'playing', winnerId: null };
}

export function createSeries(playerA: GamePlayer, playerB: GamePlayer, format: MatchFormat): SeriesState {
  const first = { ...playerA, mark: 'X' as const };
  const second = { ...playerB, mark: 'O' as const };
  return {
    format,
    round: 1,
    completedRounds: 0,
    maxRounds: maxRounds(format),
    playerAWins: 0,
    playerBWins: 0,
    draws: 0,
    winsToTake: winsRequired(format),
    completed: false,
    status: 'playing',
    winnerId: null,
    currentRoundWinnerId: null,
    winStreakPlayerId: null,
    winStreakCount: 0,
    playerA: first,
    playerB: second,
    playerX: first,
    playerO: second,
  };
}

export function recordRound(series: SeriesState, result: MatchResult): SeriesState {
  if (series.completed) {
    return series;
  }

  const currentRoundWinnerId =
    result === 'win'
      ? series.playerX.id
      : result === 'loss'
        ? series.playerO.id
        : null;

  const playerAWins = series.playerAWins + (currentRoundWinnerId === series.playerA.id ? 1 : 0);
  const playerBWins = series.playerBWins + (currentRoundWinnerId === series.playerB.id ? 1 : 0);
  const draws = series.draws + (result === 'draw' ? 1 : 0);
  const completedRounds = series.completedRounds + 1;

  let winStreakPlayerId: string | null = null;
  let winStreakCount = 0;
  if (currentRoundWinnerId !== null) {
    if (series.winStreakPlayerId === currentRoundWinnerId) {
      winStreakPlayerId = currentRoundWinnerId;
      winStreakCount = series.winStreakCount + 1;
    } else {
      winStreakPlayerId = currentRoundWinnerId;
      winStreakCount = 1;
    }
  }

  const resolution = resolveSeriesWinner(
    series.playerA,
    series.playerB,
    playerAWins,
    playerBWins,
    completedRounds,
    series.format,
  );

  const next: SeriesState = {
    ...series,
    round: completedRounds,
    completedRounds,
    playerAWins,
    playerBWins,
    draws,
    completed: resolution.completed,
    status: resolution.status,
    winnerId: resolution.winnerId,
    currentRoundWinnerId,
    winStreakPlayerId,
    winStreakCount,
  };

  if (resolution.completed) {
    return next;
  }

  return {
    ...next,
    playerX: { ...series.playerO, mark: 'X' },
    playerO: { ...series.playerX, mark: 'O' },
  };
}

export function startNextRound(series: SeriesState): SeriesState {
  if (series.completed || series.completedRounds >= series.maxRounds) {
    return series;
  }
  return {
    ...series,
    round: series.completedRounds + 1,
    currentRoundWinnerId: null,
  };
}

function findImmediateWinningMove(board: readonly BoardCell[], mark: PlayerMark): number | null {
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) { continue; }
    const copy = [...board];
    copy[i] = mark;
    if (inspectBoard(copy).winner === mark) {
      return i;
    }
  }
  return null;
}

function findForkSetupMove(board: readonly BoardCell[], mark: PlayerMark): number | null {
  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) { continue; }
    const copy = [...board];
    copy[i] = mark;
    let threats = 0;
    for (const [a, b, c] of WIN_LINES) {
      const cells = [copy[a], copy[b], copy[c]];
      if (cells.filter(x => x === mark).length === 2 && cells.filter(x => x === null).length === 1) {
        threats += 1;
      }
    }
    if (threats >= 2) {
      return i;
    }
  }
  return null;
}

export function getPersonaById(id: string): OpponentPersona {
  return OPPONENT_PERSONAS.find(p => p.id === id) ?? OPPONENT_PERSONAS[0];
}

export function choosePersonaMove(
  board: readonly BoardCell[],
  botMark: PlayerMark,
  persona: OpponentPersona,
): number | null {
  const legal = board.flatMap((cell, idx) => (cell === null ? [idx] : []));
  if (legal.length === 0) { return null; }

  const opponentMark: PlayerMark = botMark === 'X' ? 'O' : 'X';
  const corners = [0, 2, 6, 8].filter(i => board[i] === null);
  const edges = [1, 3, 5, 7].filter(i => board[i] === null);

  const winMove = findImmediateWinningMove(board, botMark);
  const blockMove = findImmediateWinningMove(board, opponentMark);
  const { strategy } = persona;

  // Even cautious players generally take a win before defending.
  if (winMove !== null && Math.random() <= strategy.winAccuracy) { return winMove; }
  if (blockMove !== null && Math.random() <= strategy.blockAccuracy) { return blockMove; }
  // Lower rated players occasionally miss a tactic and choose another legal move.
  if (Math.random() < strategy.mistakeRate) {
    return legal[Math.floor(Math.random() * legal.length)];
  }

  if (strategy.style === 'Defensive') {
    if (board[4] === null && Math.random() < strategy.centerPreference) { return 4; }
    if (edges.length > 0 && Math.random() < 0.5) {
      return edges[Math.floor(Math.random() * edges.length)];
    }
  }

  if (strategy.style === 'Tactical') {
    const fork = findForkSetupMove(board, botMark);
    if (fork !== null && Math.random() < strategy.forkChance) { return fork; }
    const oppFork = findForkSetupMove(board, opponentMark);
    if (oppFork !== null && Math.random() < 0.7) { return oppFork; }
    if (board[4] === null && Math.random() < strategy.centerPreference) { return 4; }
    if (corners.length > 0) { return corners[Math.floor(Math.random() * corners.length)]; }
  }

  if (strategy.style === 'Aggressive') {
    const fork = findForkSetupMove(board, botMark);
    if (fork !== null && Math.random() < strategy.forkChance) { return fork; }
    if (corners.length > 0 && Math.random() < strategy.cornerPreference) {
      return corners[Math.floor(Math.random() * corners.length)];
    }
    if (board[4] === null && Math.random() < strategy.centerPreference) { return 4; }
  }

  if (strategy.style === 'Unpredictable') {
    if (Math.random() < 0.45 && edges.length > 0) {
      return edges[Math.floor(Math.random() * edges.length)];
    }
    if (corners.length > 0 && Math.random() < 0.6) {
      return corners[Math.floor(Math.random() * corners.length)];
    }
  }

  if (strategy.style === 'Casual') {
    if (board[4] === null && Math.random() < strategy.centerPreference) { return 4; }
    return legal[Math.floor(Math.random() * legal.length)];
  }

  if (board[4] === null && Math.random() < 0.65) { return 4; }
  if (corners.length > 0 && Math.random() < 0.7) {
    return corners[Math.floor(Math.random() * corners.length)];
  }
  return legal[Math.floor(Math.random() * legal.length)];
}
