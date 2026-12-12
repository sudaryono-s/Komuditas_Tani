import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
if (process.env.FIRESTORE_EMULATOR_HOST) {
  initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-harga' }); // uji lokal
} else if (!sa) {
  console.error('Secret FIREBASE_SERVICE_ACCOUNT belum diisi.');
  process.exit(1);
} else {
  initializeApp({ credential: cert(JSON.parse(sa)) });
}
export const db = getFirestore();
export const messaging = getMessaging();
export { FieldValue };
