import { NativeModules } from 'react-native';

// Public OAuth Web application client ID used to request Google ID tokens.
// Keep client secrets out of this native app.
export const GOOGLE_WEB_CLIENT_ID = '92313811212-u6vm0n280osqo3mkhns1pdvaki6ietn1.apps.googleusercontent.com';
// iOS requires its own OAuth client ID and URL scheme in Info.plist.
export const GOOGLE_IOS_CLIENT_ID = '';
export const isGoogleSignInConfigured = GOOGLE_WEB_CLIENT_ID.trim().length > 0;

// Public Discord OAuth client ID. The client secret belongs only on the auth backend.
export const DISCORD_CLIENT_ID = '1578138680760078458';
export const DISCORD_REDIRECT_URI = 'tictactoe07://oauth/discord';
// Android injects this per build type: the emulator URL exists only in Debug,
// while Release is empty until an HTTPS origin is provided with -PauthApiUrl.
export const AUTH_API_URL = String(NativeModules.AppConfig?.AUTH_API_URL ?? '').trim();
export const isAuthApiConfigured = AUTH_API_URL.trim().length > 0;

