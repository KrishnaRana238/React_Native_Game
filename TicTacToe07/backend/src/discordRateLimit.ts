import type { Response as ExpressResponse } from 'express';

// Discord can return a JSON rate limit or an HTML error from its edge.
export async function discordRetrySeconds(response: Response): Promise<number | undefined> {
  const header = Number(response.headers.get('retry-after'));
  if (Number.isFinite(header) && header > 0) return Math.ceil(header);
  const body = await response.json().catch(() => null) as { retry_after?: unknown } | null;
  const seconds = body?.retry_after;
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds) : undefined;
}

export function sendDiscordLimit(res: ExpressResponse, seconds?: number) {
  res.setHeader('Cache-Control', 'no-store');
  if (seconds) res.setHeader('Retry-After', String(seconds));
  return res.status(429).json({
    error: 'temporarily_unavailable',
    error_description: seconds
      ? `Discord is limiting sign-ins. Try again in ${seconds} seconds.`
      : 'Discord is limiting sign-ins. Please try again later.',
  });
}
