import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { arrayUnion, doc, initializeFirestore, persistentLocalCache, setDoc } from 'firebase/firestore';

const env = import.meta.env;

export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  // In production, sign-in goes through this site's own /__/auth proxy (see vercel.json):
  // iPhone Home Screen apps block the third-party storage the firebaseapp.com flow needs.
  authDomain: env.PROD ? location.host : env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
});

export const auth = getAuth(app);
// Offline-first: reads come from the on-device cache, writes queue until back online.
export const db = initializeFirestore(app, { localCache: persistentLocalCache() });

export function signIn() {
  const provider = new GoogleAuthProvider();
  return env.PROD ? signInWithRedirect(auth, provider) : signInWithPopup(auth, provider);
}

export const logOut = () => signOut(auth);

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

/** Asks for notification permission and stores this device's push token on the user. */
export async function enablePush(uid: string): Promise<void> {
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
  if (!(await isSupported())) {
    throw new Error(isIOS() && !isStandalone()
      ? 'On iPhone, add JobTracker to your Home Screen first, then turn on notifications from there.'
      : 'This browser does not support push notifications.');
  }
  if (!env.VITE_FIREBASE_VAPID_KEY) throw new Error('Push is not configured yet (missing VAPID key).');
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked. Allow them for JobTracker in your phone settings.');
  }
  const token = await getToken(getMessaging(app), {
    vapidKey: env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: await navigator.serviceWorker.ready,
  });
  await setDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) }, { merge: true });
}
