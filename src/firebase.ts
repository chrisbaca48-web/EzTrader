import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  type AuthError,
  type User,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyBruRj3xE4v1lM9eIss2Gxhyd5oyGyTkuM',
  authDomain: 'eztrader-75b94.firebaseapp.com',
  projectId: 'eztrader-75b94',
  storageBucket: 'eztrader-75b94.firebasestorage.app',
  messagingSenderId: '580044980425',
  appId: '1:580044980425:web:e02165e1d68fcc73828d18',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  type AuthError,
  type User,
};
