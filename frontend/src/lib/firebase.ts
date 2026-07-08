// Firebase Auth SDK singleton.
//
// All Firebase config values are `NEXT_PUBLIC_*` because Next.js bakes them
// into the client bundle at build time — they're PUBLIC by design (the
// Firebase docs literally recommend committing them), and the security
// boundary is the "authorized domains" list in the Firebase console, not
// keeping these strings secret.
//
// The CI pipeline passes these as --build-arg to the frontend Docker build,
// so this file needs no runtime env plumbing on the box.

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// initializeApp throws if called twice. HMR / Next.js re-runs modules, so
// guard with getApps().
const app: FirebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
