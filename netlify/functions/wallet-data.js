
import admin from "firebase-admin";

if (!admin.apps.length) {
  const serviceAccount = JSON.parse(
    process.env.FIREBASE_SERVICE_ACCOUNT
  );

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

export const db = admin.firestore();
export const auth = admin.auth();
export const ADMIN_UID = "aPO8ahYRZASu0DKQ0iiaW4SOuj83";
export const FieldValue = admin.firestore.FieldValue;
