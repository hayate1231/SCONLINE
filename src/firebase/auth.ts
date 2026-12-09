import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { auth } from './client';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGooglePopup(): Promise<void> {
  await signInWithPopup(auth, googleProvider);
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}
