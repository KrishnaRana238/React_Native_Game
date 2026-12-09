import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, isGoogleSignInConfigured } from '../../config/auth';
import { AuthError, PlayerProfile } from '../../types/models';
import { GoogleAuthProvider, linkWithCredential, signInWithCredential } from 'firebase/auth';
import { getFirebaseServices } from '../../services/firebase/client';
import { saveCloudProfile } from '../../services/firebase/profiles';

let configured = false;

export async function signInWithGoogle(): Promise<{ profile: PlayerProfile | null; error: AuthError | null }> {
  if (!isGoogleSignInConfigured) {
    return { profile: null, error: { kind: 'configuration', message: 'Add your Google OAuth Web Client ID in src/config/auth.ts and configure the Android/iOS OAuth clients.' } };
  }
  try {
    if (!configured) {
      GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, ...(GOOGLE_IOS_CLIENT_ID ? { iosClientId: GOOGLE_IOS_CLIENT_ID } : {}) });
      configured = true;
    }
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') { return { profile: null, error: { kind: 'cancelled', message: 'Sign-in was cancelled.' } }; }
    const account = response.data.user;
    if (!response.data.idToken) { return { profile: null, error: { kind: 'configuration', message: 'Google did not return an ID token. Check the Web Client ID and platform OAuth setup.' } }; }
    const services = getFirebaseServices();
    const credential = GoogleAuthProvider.credential(response.data.idToken);
    const currentUser = services?.auth.currentUser;
    const firebaseUser = services
      ? currentUser?.isAnonymous
        ? (await linkWithCredential(currentUser, credential)).user
        : (await signInWithCredential(services.auth, credential)).user
      : null;
    const createdAt = new Date().toISOString();
    const profile: PlayerProfile = {
      id: firebaseUser?.uid ?? `google:${account.id}`,
      displayName: firebaseUser?.displayName?.trim() || account.name?.trim() || account.email.split('@')[0],
      username: account.email.split('@')[0],
      avatarId: 'star', provider: 'google', createdAt,
      email: firebaseUser?.email ?? account.email,
      photoUrl: firebaseUser?.photoURL ?? account.photo ?? undefined,
    };
    try { await saveCloudProfile(profile); } catch { /* Authentication can succeed while Firestore is unavailable. */ }
    return {
      profile,
      error: null,
    };
  } catch (error: unknown) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
      return { profile: null, error: { kind: 'cancelled', message: 'Sign-in was cancelled.' } };
    }
    const message = error instanceof Error ? error.message : 'Google sign-in failed.';
    return { profile: null, error: { kind: 'unknown', message } };
  }
}

export async function signOutGoogle(): Promise<void> {
  if (configured && GoogleSignin.hasPreviousSignIn()) { await GoogleSignin.signOut(); }
}
