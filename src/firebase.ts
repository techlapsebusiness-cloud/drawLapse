import { getApps, initializeApp, type FirebaseApp } from "firebase/app";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "AIzaSyADA77USJe-doI5ythDOMSBjnili-wtdhA",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "drawlapse.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "drawlapse",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? "drawlapse.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "1018797767378",
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "1:1018797767378:web:a0161aedd07911979c8b0b",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "G-X1DFY08YX6",
};

export function initFirebase(): FirebaseApp {
  return getApps()[0] ?? initializeApp(firebaseConfig);
}
