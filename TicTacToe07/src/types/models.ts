export type AvatarId = 'comet' | 'fox' | 'owl' | 'cat' | 'robot' | 'star';
export type AuthProvider = 'guest' | 'google' | 'discord' | 'bot';
export type PlayerMark = 'X' | 'O';
export type BoardCell = PlayerMark | null;
export type GameMode = 'passAndPlay' | 'ai' | 'online' | 'friend';
export type MatchFormat = 'single' | 'bestOf3' | 'bestOf5';
export type GameStatus = 'playing' | 'won' | 'draw';
export type MatchResult = 'win' | 'loss' | 'draw';
export type ThemeId = 'midnight' | 'ocean' | 'orchid';

export interface PlayerProfile {
  id: string;
  displayName: string;
  username: string;
  avatarId: AvatarId;
  provider: AuthProvider;
  createdAt: string;
  email?: string;
  photoUrl?: string;
  discordId?: string;
}

export interface AuthError {
  kind: 'configuration' | 'cancelled' | 'network' | 'unknown';
  message: string;
}

export type AuthenticationState =
  | { status: 'signedOut' }
  | { status: 'signedIn'; profile: PlayerProfile }
  | { status: 'error'; error: AuthError };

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
  difficulty?: string;
  isBot?: boolean;
  connected?: boolean;
}

export interface RoundResult {
  status: GameStatus;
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

export interface GameSessionConfig {
  mode: GameMode;
  format: MatchFormat;
  playerX: GamePlayer;
  playerO: GamePlayer;
  aiProfile?: AiOpponentProfile;
  matchId?: string;
  roomCode?: string;
}

export interface QuickCommentDefinition {
  id: string;
  text: string;
}

export interface QuickCommentEvent {
  eventId: string;
  commentId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}

export interface MultiplayerMatchSnapshot {
  matchId: string;
  source: 'online' | 'friend';
  roomCode: string | null;
  format: MatchFormat;
  board: BoardCell[];
  turn: PlayerMark;
  series: SeriesState;
  roundSummary: {
    result: RoundResult;
    playersForRound: { x: GamePlayer; o: GamePlayer };
    completed: boolean;
  } | null;
  isBotMatch: boolean;
  readyForNextRound: string[];
  rematchRequestedBy: string[];
  rematchMatchId: string | null;
  lastComment: QuickCommentEvent | null;
  updatedAt: number;
}

export interface PrivateRoomSnapshot {
  code: string;
  inviteLink: string;
  format: MatchFormat;
  status: 'waiting' | 'matched' | 'cancelled' | 'expired';
  host: GamePlayer;
  guest: GamePlayer | null;
  matchId: string | null;
  expiresAt: number;
}

export interface GameStatistics {
  totalMatches: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number;
  currentWinStreak: number;
  bestWinStreak: number;
  aiVictories: number;
  offlineVictories: number;
  bestOf3Victories: number;
  bestOf5Victories: number;
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  goal: number;
  stat: 'wins' | 'draws' | 'totalMatches' | 'aiVictories' | 'expertWins' | 'comebackWins' | 'bestOf3Victories' | 'bestOf5Victories';
}

export interface AchievementProgress extends AchievementDefinition {
  progress: number;
  unlockedAt: string | null;
}

export interface CosmeticSelection {
  theme: ThemeId;
  markStyle: 'classic' | 'rounded';
  victoryEffect: 'confetti' | 'sparkle';
  unlockedIds: string[];
}

export interface GameSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  theme: ThemeId;
}

export interface MatchCompletion {
  result: MatchResult;
  mode: GameMode;
  format: MatchFormat;
  aiDifficulty?: string;
  comeback: boolean;
  finalScore: { playerA: number; playerB: number; draws: number };
}

export interface AiOpponentProfile {
  id: string;
  displayName: string;
  avatarId: AvatarId;
  difficulty: 'Beginner' | 'Easy' | 'Medium' | 'Hard' | 'Expert';
  personality: 'random' | 'defensive' | 'aggressive' | 'strategic';
  strategy: { tacticalAccuracy: number; useMinimax: boolean; prefersCorners: boolean };
  reactionDelayMs: number;
  description: string;
}
