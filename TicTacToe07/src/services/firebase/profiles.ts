import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { PlayerProfile } from '../../types/models';
import { getFirebaseServices } from './client';

/** Idempotently creates or refreshes the signed-in player's private profile record. */
export async function saveCloudProfile(profile: PlayerProfile): Promise<void> {
  const services = getFirebaseServices();
  if (!services) { return; }
  const reference = doc(services.firestore, 'users', profile.id);
  const existing = await getDoc(reference);
  const createdAt = existing.exists() ? existing.data().createdAt : serverTimestamp();
  await setDoc(reference, {
    uid: profile.id,
    provider: profile.provider,
    displayName: profile.displayName,
    username: profile.username,
    avatarId: profile.avatarId,
    photoUrl: profile.photoUrl ?? null,
    email: profile.email ?? null,
    discordId: profile.discordId ?? null,
    createdAt,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

