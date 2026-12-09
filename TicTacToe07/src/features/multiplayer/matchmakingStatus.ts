const AFTER_SEARCH_STATUSES = [
  'STILL SEARCHING FOR OPPONENTS...',
  'CHECKING FOR AVAILABLE PLAYERS...',
  'KEEPING YOUR PLACE IN THE MATCHMAKING QUEUE...',
] as const;

export function getMatchmakingStatus(elapsedSeconds: number): string {
  const elapsed = Math.max(0, elapsedSeconds);
  if (elapsed < 5) { return 'CONNECTING TO SERVER...'; }
  if (elapsed < 12) { return 'SEARCHING FOR OPPONENTS...'; }
  if (elapsed < 20) { return 'PREPARING YOUR MATCH...'; }
  const cycle = Math.floor((elapsed - 20) / 4) % AFTER_SEARCH_STATUSES.length;
  return AFTER_SEARCH_STATUSES[cycle];
}
