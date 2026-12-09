import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_SETTINGS } from '../config/game';
import { AchievementCounters, updateAchievements } from '../features/achievements/service';
import { signInWithGoogle, signOutGoogle } from '../features/authentication/googleAuth';
import { signInWithDiscord } from '../features/authentication/discordAuth';
import { defaultCosmetics, unlockCosmetics } from '../features/progression/cosmetics';
import { emptyStatistics, recordCompletedMatch } from '../features/statistics/service';
import { storage } from '../services/storage/storage';
import { getFirebaseServices } from '../services/firebase/client';
import { saveCloudProfile } from '../services/firebase/profiles';
import { signInAnonymously, signInWithCustomToken, signOut as signOutFirebase } from 'firebase/auth';
import { AUTH_API_URL } from '../config/auth';
import { AchievementProgress, AuthError, CosmeticSelection, GameSettings, GameStatistics, MatchCompletion, PlayerProfile } from '../types/models';

const PROFILE_KEY = 'tictac:current-profile';
const SETTINGS_KEY = 'tictac:settings';
const playerDataKey = (profileId: string) => `tictac:player:${profileId}`;

interface SavedPlayerData {
  statistics: GameStatistics;
  achievements: AchievementProgress[];
  cosmetics: CosmeticSelection;
  counters: AchievementCounters;
}

interface AppContextValue {
  ready: boolean;
  profile: PlayerProfile | null;
  statistics: GameStatistics;
  achievements: AchievementProgress[];
  cosmetics: CosmeticSelection;
  settings: GameSettings;
  authError: AuthError | null;
  createGuest: (name: string, avatarId: PlayerProfile['avatarId']) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInDiscord: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (changes: Partial<Pick<PlayerProfile, 'displayName' | 'username' | 'avatarId'>>) => Promise<void>;
  updateSettings: (changes: Partial<GameSettings>) => Promise<void>;
  selectTheme: (theme: GameSettings['theme']) => Promise<void>;
  selectMarkStyle: (style: CosmeticSelection['markStyle']) => Promise<void>;
  selectVictoryEffect: (effect: CosmeticSelection['victoryEffect']) => Promise<void>;
  completeMatch: (completion: MatchCompletion) => Promise<string[]>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [ready, setReady] = useState(false);
  const [profile, setProfileState] = useState<PlayerProfile | null>(null);
  const [statistics, setStatistics] = useState<GameStatistics>(emptyStatistics);
  const [achievements, setAchievements] = useState<AchievementProgress[]>([]);
  const [cosmetics, setCosmetics] = useState<CosmeticSelection>(defaultCosmetics);
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);
  const [counters, setCounters] = useState<AchievementCounters>({ expertWins: 0, comebackWins: 0 });
  const [authError, setAuthError] = useState<AuthError | null>(null);

  useEffect(() => {
    let alive = true;
    const hydrate = async () => {
      const [persistedProfile, savedSettings] = await Promise.all([
        storage.read<PlayerProfile | null>(PROFILE_KEY, null),
        storage.read<GameSettings>(SETTINGS_KEY, INITIAL_SETTINGS),
      ]);
      let savedProfile = persistedProfile;
      if (savedProfile?.provider === 'discord') {
        const firebase = getFirebaseServices();
        if (firebase) {
          try {
            await firebase.auth.authStateReady();
            const restoredUser = firebase.auth.currentUser;
            if (restoredUser?.uid !== savedProfile.id) {
              savedProfile = null;
              await storage.remove(PROFILE_KEY);
            } else if (restoredUser) {
              try {
                await restoredUser.getIdToken();
              } catch (error) {
                const code = (error as { code?: string }).code;
                if (code === 'auth/user-token-expired' || code === 'auth/invalid-user-token' || code === 'auth/user-disabled') {
                  await signOutFirebase(firebase.auth);
                  savedProfile = null;
                  await storage.remove(PROFILE_KEY);
                }
              }
            }
          } catch {
            // Keep the local game profile available if auth restoration is temporarily unavailable.
          }
        }
      }
      const savedData = savedProfile
        ? await storage.read<SavedPlayerData | null>(playerDataKey(savedProfile.id), null)
        : null;
      if (!alive) { return; }
      setProfileState(savedProfile);
      setSettings(savedSettings);
      setStatistics(savedData?.statistics ?? emptyStatistics());
      setAchievements(savedData?.achievements ?? []);
      setCosmetics(savedData?.cosmetics ?? defaultCosmetics());
      setCounters(savedData?.counters ?? { expertWins: 0, comebackWins: 0 });
      setReady(true);
    };
    void hydrate();
    return () => { alive = false; };
  }, []);

  const persistPlayer = useCallback(async (next: SavedPlayerData, target: PlayerProfile | null = profile) => {
    if (target) { await storage.write(playerDataKey(target.id), next); }
  }, [profile]);

  const createGuest = useCallback(async (name: string, avatarId: PlayerProfile['avatarId']) => {
    const normalizedName = name.trim().slice(0, 18);
    if (!normalizedName) { return; }
    const firebase = getFirebaseServices();
    let firebaseUser = firebase?.auth.currentUser ?? null;
    if (firebase && !firebaseUser) {
      try {
        firebaseUser = (await signInAnonymously(firebase.auth)).user;
      } catch {
        // Fallback: mint a verified Firebase guest session via the auth backend when anonymous sign-in is disabled.
        try {
          if (!AUTH_API_URL.trim()) { throw new Error('No remote auth backend configured.'); }
          const response = await fetch(`${AUTH_API_URL.replace(/\/$/, '')}/auth/guest/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ displayName: normalizedName }),
          });
          if (response.ok) {
            const payload = (await response.json()) as { customToken?: string };
            if (payload.customToken) {
              firebaseUser = (await signInWithCustomToken(firebase.auth, payload.customToken)).user;
            }
          }
        } catch {
          // Offline fallback: local guest profile remains functional for offline modes.
        }
      }
    }
    const guest: PlayerProfile = {
      id: firebaseUser?.uid ?? `guest:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`,
      displayName: normalizedName,
      username: normalizedName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18) || 'player',
      avatarId, provider: 'guest', createdAt: new Date().toISOString(),
    };
    setProfileState(guest);
    setStatistics(emptyStatistics());
    setAchievements([]);
    setCosmetics(defaultCosmetics());
    setCounters({ expertWins: 0, comebackWins: 0 });
    await storage.write(PROFILE_KEY, guest);
    await persistPlayer({ statistics: emptyStatistics(), achievements: [], cosmetics: defaultCosmetics(), counters: { expertWins: 0, comebackWins: 0 } }, guest);
    try { await saveCloudProfile(guest); } catch { /* Keep guest play available when Firebase or the network is unavailable. */ }
  }, [persistPlayer]);

  const signInGoogle = useCallback(async () => {
    setAuthError(null);
    const result = await signInWithGoogle();
    if (result.error || !result.profile) { setAuthError(result.error); return; }
    // If linking a guest, retain the active local progress under the Google profile.
    const nextProfile = profile?.provider === 'guest'
      ? { ...result.profile, createdAt: profile.createdAt }
      : result.profile;
    setProfileState(nextProfile);
    await storage.write(PROFILE_KEY, nextProfile);
    await persistPlayer({ statistics, achievements, cosmetics, counters }, nextProfile);
    if (profile?.provider === 'guest') {
      await storage.write(playerDataKey(nextProfile.id), { statistics, achievements, cosmetics, counters });
    }
  }, [profile, statistics, achievements, cosmetics, counters, persistPlayer]);

  const signInDiscord = useCallback(async () => {
    setAuthError(null);
    const result = await signInWithDiscord();
    if (result.error || !result.profile) { setAuthError(result.error); return; }
    const nextProfile = profile?.provider === 'guest' || (profile?.provider === 'discord' && profile.id === result.profile.id)
      ? { ...result.profile, createdAt: profile.createdAt }
      : result.profile;
    setProfileState(nextProfile);
    await storage.write(PROFILE_KEY, nextProfile);
    await persistPlayer({ statistics, achievements, cosmetics, counters }, nextProfile);
    if (profile?.provider === 'guest') {
      await storage.write(playerDataKey(nextProfile.id), { statistics, achievements, cosmetics, counters });
    }
  }, [profile, statistics, achievements, cosmetics, counters, persistPlayer]);

  const signOut = useCallback(async () => {
    try { await signOutGoogle(); } catch { /* local sign-out still completes */ }
    const firebase = getFirebaseServices();
    if (firebase) { try { await signOutFirebase(firebase.auth); } catch { /* local sign-out still completes */ } }
    setProfileState(null);
    setStatistics(emptyStatistics());
    setAchievements([]);
    setCosmetics(defaultCosmetics());
    setCounters({ expertWins: 0, comebackWins: 0 });
    setAuthError(null);
    await storage.remove(PROFILE_KEY);
  }, []);

  const updateProfile = useCallback(async (changes: Partial<Pick<PlayerProfile, 'displayName' | 'username' | 'avatarId'>>) => {
    if (!profile) { return; }
    const next = { ...profile, ...changes };
    setProfileState(next);
    await storage.write(PROFILE_KEY, next);
    try { await saveCloudProfile(next); } catch { /* The local profile update remains usable offline. */ }
  }, [profile]);

  const updateSettings = useCallback(async (changes: Partial<GameSettings>) => {
    const next = { ...settings, ...changes };
    setSettings(next);
    await storage.write(SETTINGS_KEY, next);
  }, [settings]);

  const selectTheme = useCallback(async (theme: GameSettings['theme']) => {
    if (cosmetics.unlockedIds.includes(`theme-${theme}`)) {
      const nextCosmetics = { ...cosmetics, theme };
      setCosmetics(nextCosmetics);
      await persistPlayer({ statistics, achievements, cosmetics: nextCosmetics, counters });
      await updateSettings({ theme });
    }
  }, [cosmetics, statistics, achievements, counters, persistPlayer, updateSettings]);

  const selectMarkStyle = useCallback(async (style: CosmeticSelection['markStyle']) => {
    if (cosmetics.unlockedIds.includes(`mark-${style}`)) {
      const next = { ...cosmetics, markStyle: style };
      setCosmetics(next);
      await persistPlayer({ statistics, achievements, cosmetics: next, counters });
    }
  }, [cosmetics, statistics, achievements, counters, persistPlayer]);

  const selectVictoryEffect = useCallback(async (effect: CosmeticSelection['victoryEffect']) => {
    if (cosmetics.unlockedIds.includes(`effect-${effect}`)) {
      const next = { ...cosmetics, victoryEffect: effect };
      setCosmetics(next);
      await persistPlayer({ statistics, achievements, cosmetics: next, counters });
    }
  }, [cosmetics, statistics, achievements, counters, persistPlayer]);

  const completeMatch = useCallback(async (completion: MatchCompletion): Promise<string[]> => {
    const nextStatistics = recordCompletedMatch(statistics, completion);
    const nextCounters = {
      expertWins: counters.expertWins + (completion.result === 'win' && completion.mode === 'ai' && completion.aiDifficulty === 'Expert' ? 1 : 0),
      comebackWins: counters.comebackWins + (completion.result === 'win' && completion.comeback ? 1 : 0),
    };
    const nextAchievements = updateAchievements(nextStatistics, counters, achievements, completion);
    const nextCosmetics = unlockCosmetics(cosmetics, nextAchievements);
    setStatistics(nextStatistics);
    setCounters(nextCounters);
    setAchievements(nextAchievements);
    setCosmetics(nextCosmetics);
    await persistPlayer({ statistics: nextStatistics, achievements: nextAchievements, cosmetics: nextCosmetics, counters: nextCounters });
    const previousIds = new Set(achievements.filter(item => item.unlockedAt).map(item => item.id));
    return nextAchievements.filter(item => item.unlockedAt && !previousIds.has(item.id)).map(item => item.name);
  }, [statistics, counters, achievements, cosmetics, persistPlayer]);

  const value = useMemo<AppContextValue>(() => ({
    ready, profile, statistics, achievements, cosmetics, settings, authError,
    createGuest, signInGoogle, signInDiscord, signOut, updateProfile, updateSettings, selectTheme, selectMarkStyle, selectVictoryEffect, completeMatch,
  }), [ready, profile, statistics, achievements, cosmetics, settings, authError, createGuest, signInGoogle, signInDiscord, signOut, updateProfile, updateSettings, selectTheme, selectMarkStyle, selectVictoryEffect, completeMatch]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) { throw new Error('useApp must be used inside AppProvider'); }
  return value;
}
