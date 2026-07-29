/*
  Script to set custom claim `admin: true` for a Firebase Auth user using Admin SDK.

  Usage:
    1. Download service account JSON from Firebase Console (Project settings → Service accounts → Generate new private key).
       Save it as `serviceAccountKey.json` in the project root (DO NOT commit this file to git).
    2. Install firebase-admin: npm install firebase-admin
    3. Run: node set-admin.js <USER_UID>
       Example: node set-admin.js BVDQ8CBVf7SWIAoIl2WR0w...

  The script will set custom claim { admin: true } on the specified user.
*/

const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

const SERVICE_ACCOUNT_PATH = path.resolve(process.cwd(), 'serviceAccountKey.json');

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
  console.error('\nERROR: serviceAccountKey.json not found in project root.\n\n- Go to Firebase Console → Project settings → Service accounts → Generate new private key.\n- Save the downloaded JSON as serviceAccountKey.json in this project root.\n- Do NOT commit that file to git.');
  process.exit(1);
}

const serviceAccount = require(SERVICE_ACCOUNT_PATH);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const uid = process.argv[2];
if (!uid) {
  console.error('Usage: node set-admin.js <USER_UID>');
  process.exit(1);
}

admin.auth().setCustomUserClaims(uid, { admin: true })
  .then(() => {
    console.log(`Success: admin claim set for UID ${uid}`);
    console.log('Note: The user must refresh their ID token (sign out and sign in, or call getIdToken(true)) to see the new claim.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Error setting custom claim:', err);
    process.exit(1);
  });
