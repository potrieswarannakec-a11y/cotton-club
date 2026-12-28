/**
 * MothersTextiles — Cotton Club | Live Firebase Configuration
 * Project: motherstextiles-cotton-club
 */

export const USE_FIREBASE = true;

export const ADMIN_EMAILS = [
  "admin@motherstextiles.com",
  "motherstextiles006@gmail.com",
  "potrieswarannakec@gmail.com",
];

export const firebaseConfig = {
  apiKey: "AIzaSyBGtAYJ4_8TWKlJVEFxL07XKQ96Hie9WmQ",
  authDomain: "motherstextiles-cotton-club.firebaseapp.com",
  projectId: "motherstextiles-cotton-club",
  storageBucket: "motherstextiles-cotton-club.firebasestorage.app",
  messagingSenderId: "111914625101",
  appId: "1:111914625101:web:6ab702f81eac280aa65404",
};

export async function initFirebase() {
  if (!USE_FIREBASE) {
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
