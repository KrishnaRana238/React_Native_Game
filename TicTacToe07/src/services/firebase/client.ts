import * as Keychain from 'react-native-keychain';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth, getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import { FIREBASE_CONFIG, isFirebaseConfigured } from '../../config/firebase';

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  firestore: Firestore;
}

let services: FirebaseServices | null | undefined;

// Firebase's refresh token and auth state are persisted per Firebase key in
// the OS Keychain/Android Keystore. App profile/game settings remain in AsyncStorage.
const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    const stored = await Keychain.getGenericPassword({ service: key });
    return stored ? stored.password : null;
  },
  async setItem(key: string, value: string): Promise<void> {
    await Keychain.setGenericPassword('firebase-auth', value, {
      service: key,
      accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  },
  async removeItem(key: string): Promise<void> {
    await Keychain.resetGenericPassword({ service: key });
  },
};

export function getFirebaseServices(): FirebaseServices | null {
  if (services !== undefined) { return services; }
  if (!isFirebaseConfigured) { services = null; return services; }

  const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
  let auth: Auth;
  try {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(secureAuthStorage as Parameters<typeof getReactNativePersistence>[0]),
    });
  } catch {
    // Fast refresh can initialize the default app before this module is re-evaluated.
    auth = getAuth(app);
  }
  services = { app, auth, firestore: getFirestore(app) };
  return services;
}

