import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

export const firebaseConfig = {
  apiKey: "AIzaSyAZvUMolSLc1AeChQvzqt94Ho7bsZqw8hI",
  authDomain: "jkr-laundry-pos.firebaseapp.com",
  projectId: "jkr-laundry-pos",
  storageBucket: "jkr-laundry-pos.firebasestorage.app",
  messagingSenderId: "293166048132",
  appId: "1:293166048132:web:0815012f651ca49c1073d1",
  measurementId: "G-YW19MQ4CEK"
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firestoreDb = getFirestore(firebaseApp);
export const db = firestoreDb;