import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { blankJob, DEFAULT_SETTINGS, type Job, type Settings } from './lib/domain';

/** undefined while Firebase restores the session, null when signed out. */
export function useUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return user;
}

const jobsCol = (uid: string) => collection(db, 'users', uid, 'jobs');

export interface UserData { jobs: Job[] | null; settings: Settings; pushOn: boolean }

export function useUserData(uid: string): UserData {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [profile, setProfile] = useState<{ settings: Settings; pushOn: boolean }>({ settings: DEFAULT_SETTINGS, pushOn: false });
  useEffect(() => {
    const base = blankJob(0);
    const offJobs = onSnapshot(jobsCol(uid), (snap) =>
      // Spread over a blank job so documents missing newer fields still render.
      setJobs(snap.docs.map((d) => ({ ...base, ...d.data(), id: d.id }) as Job)));
    const offUser = onSnapshot(doc(db, 'users', uid), (snap) => {
      const d = snap.data() ?? {};
      setProfile({ settings: { ...DEFAULT_SETTINGS, ...d.settings }, pushOn: (d.fcmTokens ?? []).length > 0 });
    });
    return () => { offJobs(); offUser(); };
  }, [uid]);
  return { jobs, ...profile };
}

/** Returns the new id at once; the write itself syncs in the background (works offline). */
export function createJob(uid: string, job: Omit<Job, 'id'>): string {
  const ref = doc(jobsCol(uid));
  setDoc(ref, job).catch(reportError);
  return ref.id;
}

// Writes resolve once queued locally; offline they sync later, so callers don't await them.
export const patchJob = (uid: string, id: string, patch: Partial<Job>) =>
  updateDoc(doc(jobsCol(uid), id), patch as Record<string, unknown>).catch(reportError);

export const removeJob = (uid: string, id: string) => deleteDoc(doc(jobsCol(uid), id)).catch(reportError);

export const saveSettings = (uid: string, settings: Settings) =>
  setDoc(doc(db, 'users', uid), { settings }, { merge: true }).catch(reportError);

function reportError(e: unknown) {
  console.error(e);
  alert(`Could not save: ${e instanceof Error ? e.message : e}`);
}
