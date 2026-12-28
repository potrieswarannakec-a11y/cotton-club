# Firebase Setup Guide — MothersTextiles Cotton Club

This guide connects your live **MothersTextiles — Cotton Club** site (`https://potrieswarannakec-a11y.github.io/cotton-club/`) to **Firebase Authentication** and **Cloud Firestore**.

## Step 1: Create a Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and sign in with your Google account (`motherstextiles006@gmail.com`).
2. Click **Add project**, name it **`motherstextiles-cotton-club`**, and click **Create project**.

## Step 2: Enable Authentication (Email/Password)
1. In the left menu, open **Build → Authentication**.
2. Click **Get started** → **Sign-in method** → enable **Email/Password**.
3. Go to the **Users** tab and click **Add user** to create your Admin account (e.g., `admin@motherstextiles.com` or `motherstextiles006@gmail.com`) with a strong password.

## Step 3: Create Cloud Firestore Database
1. In the left menu, open **Build → Firestore Database**.
2. Click **Create database** → choose **Start in production mode** → pick your nearest region (e.g., `asia-south1` Mumbai) → **Enable**.
3. Open the **Rules** tab, paste the contents of `firestore.rules`, and click **Publish**.
   - These rules enforce **Admin-only sales entry**, **Admin-only commission % assignment**, and **Admin-only payout approval** on Google's servers!

## Step 4: Connect Your Config to `firebase-config.js`
1. Go to **Project Settings** (gear icon) → **General** → **Your apps** → click the Web icon (`</>`).
2. Register app name `Cotton Club Web`, copy the `firebaseConfig` values.
3. Open `firebase-config.js`, paste your values, and change:
   ```js
   export const USE_FIREBASE = true;
   ```
4. Commit and push to GitHub — GitHub Pages updates automatically in ~1 minute!

## Firestore Collections Used
- `settings/rules` — Global target limit, calculation mode, default %, referral bonus, Level 2 bonus.
- `members/{memberId}` — Member name, ID, email, city, `sponsorId` (for the MLM tree), `volume`, `assignedRate` (%), `payoutStatus`.
- `salesLog/{saleId}` — Admin-only verified sales audit log.
- `ledger/{entryId}` — Member commission ledger entries.
