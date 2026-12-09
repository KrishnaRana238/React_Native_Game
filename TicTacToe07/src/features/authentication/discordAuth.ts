import { authorize } from 'react-native-app-auth';
import { signInWithCustomToken } from 'firebase/auth';
import { AUTH_API_URL, DISCORD_CLIENT_ID, DISCORD_REDIRECT_URI } from '../../config/auth';
import { getFirebaseServices } from '../../services/firebase/client';
import { saveCloudProfile } from '../../services/firebase/profiles';
import { AuthError, PlayerProfile } from '../../types/models';

const isDevelopmentHttpBackend = __DEV__ && AUTH_API_URL.startsWith('http://');

const configuration = {
  clientId: DISCORD_CLIENT_ID,
  redirectUrl: DISCORD_REDIRECT_URI,
  scopes: ['identify'],
  serviceConfiguration: {
    authorizationEndpoint: 'https://discord.com/oauth2/authorize',
    tokenEndpoint: `${AUTH_API_URL.replace(/\/$/, '')}/auth/discord/token`,
  },
  usePKCE: true,
  useNonce: false,
  dangerouslyAllowInsecureHttpRequests: isDevelopmentHttpBackend,
};

let discordSignInPending = false;

export async function signInWithDiscord(): Promise<{ profile: PlayerProfile | null; error: AuthError | null }> {
  if (discordSignInPending) {
    return { profile: null, error: { kind: 'unknown', message: 'Discord sign-in is already in progress.' } };
  }
  if (!AUTH_API_URL.trim()) {
    return { profile: null, error: { kind: 'configuration', message: 'Set AUTH_API_URL in src/config/auth.ts to your deployed HTTPS auth backend.' } };
  }
  try {
    if (new URL(AUTH_API_URL).protocol !== 'https:' && !isDevelopmentHttpBackend) {
      return { profile: null, error: { kind: 'configuration', message: 'Discord sign-in requires an HTTPS auth backend URL.' } };
    }
  } catch {
    return { profile: null, error: { kind: 'configuration', message: 'AUTH_API_URL must be a valid HTTPS URL.' } };
  }
  const services = getFirebaseServices();
  if (!services) {
    return { profile: null, error: { kind: 'configuration', message: 'Configure the Firebase app values in src/config/firebase.ts before signing in with Discord.' } };
  }

  discordSignInPending = true;
  try {
    // AppAuth opens Discord in the system browser, creates the PKCE verifier,
    // and validates OAuth state before sending the code to our token endpoint.
    const response = await authorize(configuration);
    if (response.authorizeAdditionalParameters?.iss !== 'https://discord.com') {
      return { profile: null, error: { kind: 'unknown', message: 'Discord returned an unexpected OAuth issuer.' } };
    }
    if (!response.accessToken) {
      return { profile: null, error: { kind: 'configuration', message: 'The auth backend did not return a Firebase custom token.' } };
    }

    // The backend has exchanged the single-use code, verified /users/@me,
    // and returned a Firebase custom token. Firebase persists its refresh
    // session in the OS Keychain/Keystore persistence configured by the app.
    const credential = await signInWithCustomToken(services.auth, response.accessToken);
    const token = await credential.user.getIdTokenResult(true);
    const discordId = String(token.claims.discordId ?? '');
    const username = String(token.claims.discordUsername ?? '');
    const globalName = String(token.claims.discordGlobalName ?? '');
    const avatarHash = String(token.claims.discordAvatar ?? '');
    if (!discordId || !username || credential.user.uid !== `discord_${discordId}`) {
      return { profile: null, error: { kind: 'unknown', message: 'The Firebase session did not contain a verified Discord identity.' } };
    }
    const avatarUrl = avatarHash
      ? `https://cdn.discordapp.com/avatars/${discordId}/${avatarHash}.${avatarHash.startsWith('a_') ? 'gif' : 'png'}?size=256`
      : undefined;
    const profile: PlayerProfile = {
      id: credential.user.uid,
      displayName: (globalName || username).slice(0, 18),
      username,
      avatarId: 'star',
      provider: 'discord',
      discordId,
      createdAt: new Date().toISOString(),
      photoUrl: avatarUrl,
    };
    // Firestore profile sync is best-effort. Authentication has already
    // succeeded, so an offline Firestore client must not reject Discord login.
    try {
      await saveCloudProfile(profile);
    } catch {
      // AppContext persists the signed-in profile and game data locally.
    }
    return { profile, error: null };
  } catch (error: unknown) {
    const authError = error as { code?: string; message?: string };
    if (authError.code === 'authentication_canceled' || authError.code === 'authentication_cancelled') {
      return { profile: null, error: { kind: 'cancelled', message: 'Discord sign-in was cancelled.' } };
    }
    if (authError.code === 'auth/invalid-custom-token') {
      return { profile: null, error: { kind: 'configuration', message: 'Firebase rejected the backend token. Check that both services use the same Firebase project.' } };
    }
    const message = authError.message ?? 'Discord sign-in failed. Check your connection and try again.';
    const expired = authError.code === 'auth/custom-token-expired' || /invalid_grant|expired|invalid authorization code/i.test(message);
    const kind = authError.code?.includes('network') || message.toLowerCase().includes('network') ? 'network' : 'unknown';
    return {
      profile: null,
      error: { kind, message: expired ? 'Discord authorization expired. Please start sign-in again.' : message },
    };
  } finally {
    discordSignInPending = false;
  }
}
