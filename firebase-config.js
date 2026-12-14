/**
 * Firebase Configuration & Initialization (Firebase Modular SDK v10+)
 *
 * SETUP INSTRUCTIONS:
 * 1. Go to https://console.firebase.google.com/ and create a new project (or open an existing one).
 * 2. In the left sidebar, navigate to Build -> Realtime Database and click "Create Database".
 * 3. Choose your database location and start in Test Mode (or configure your security rules).
 * 4. Go to Project Settings (gear icon) -> General -> Your apps -> Add app -> Web (</>).
 * 5. Copy your Firebase configuration object and paste the values below.
 *    IMPORTANT: Ensure `databaseURL` matches your Realtime Database URL
 *    (found under Realtime Database -> Data tab, e.g. https://your-project-default-rtdb.firebaseio.com).
 */

import { initializeApp } from "firebase/app";
import { getDatabase, ref } from "firebase/database";

// Replace the placeholder values below with your Firebase project credentials
export const firebaseConfig = {
  apiKey: "AIzaSyBaSf4UTvgIlM8uYTi29GvH2xXgY4Bn7cc",
  authDomain: "student-management-syste-71095.firebaseapp.com",
  databaseURL: "https://student-management-syste-71095-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "student-management-syste-71095",
  storageBucket: "student-management-syste-71095.firebasestorage.app",
  messagingSenderId: "93063122316",
  appId: "1:93063122316:web:d06e360c2ddb692aa29aa9",
  measurementId: "G-65PP16LPGD",
};

/**
 * Verifies whether placeholder values have been replaced with real Firebase config.
 */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith("YOUR_") &&
    firebaseConfig.databaseURL &&
    !firebaseConfig.databaseURL.includes("YOUR_PROJECT_ID") &&
    /^https:\/\/.+/.test(firebaseConfig.databaseURL)
);

let app = null;
let database = null;
let studentsRef = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  database = getDatabase(app);
  studentsRef = ref(database, "students");
}

export { app, database, studentsRef };
