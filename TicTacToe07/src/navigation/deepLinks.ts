/**
 * Parses room join invitation deep links such as:
 * - tictactoe07://join/5824
 * - tictactoe07://join?code=5824
 * Ignores OAuth redirects such as tictactoe07://oauth/discord.
 */
export function parseRoomInviteLink(url: string | null | undefined): string | null {
  if (!url) { return null; }
  const trimmed = url.trim();
  const pathMatch = /^tictactoe07:\/\/join\/(\d{4})(?:[/?#]|$)/i.exec(trimmed);
  if (pathMatch) {
    return pathMatch[1];
  }
  const queryMatch = /^tictactoe07:\/\/join\/?\?[^#]*\bcode=(\d{4})\b/i.exec(trimmed);
  if (queryMatch) {
    return queryMatch[1];
  }
  return null;
}
