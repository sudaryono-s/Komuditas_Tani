import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from 'firebase/firestore';

// Diisi saat build dari GitHub Secrets (lihat .github/workflows).
let config = {};
try { config = JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG || '{}'); } catch { /* kosong */ }
export const konfigurasiAda = Boolean(config.apiKey);
export const EMAIL_ADMIN = (import.meta.env.VITE_ADMIN_EMAIL || '').toLowerCase();

export const app = konfigurasiAda ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;
// Cache lokal: data tetap tampil & input tetap tersimpan saat offline, lalu terkirim saat online.
export const db = app ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }) : null;

// Hanya untuk uji lokal dengan Firebase Emulator.
if (app && import.meta.env.VITE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
