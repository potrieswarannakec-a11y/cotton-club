/**
 * MothersTextiles — Cotton Club | Firebase Configuration
 *
 * Replace the placeholder values below with your Firebase Web App config from:
 * Firebase Console -> Project Settings -> General -> Your apps -> Web app (</>)
 *
 * Once configured, switch USE_FIREBASE to true to connect live Firebase Auth
 * and Cloud Firestore for real multi-user accounts and Admin-only sales storage.
 */

export const USE_FIREBASE = false;

export const ADMIN_EMAILS = [
  "admin@motherstextiles.com",
  "motherstextiles006@gmail.com",
];

export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};

export async function initFirebase() {
  if (!USE_FIREBASE || firebaseConfig.apiKey.startsWith("YOUR_")) {
    return { enabled: false, app: null, auth: null, db: null };
  }

  const [{ initializeApp }, authMod, dbMod] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js"),
  ]);

  const app = initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = dbMod.getFirestore(app);

  return {
    enabled: true,
    app,
    auth,
    db,
    authMod,
    dbMod,
  };
}
