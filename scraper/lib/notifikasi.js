import { db, messaging, FieldValue } from './firestore.js';

// Kirim notifikasi ke semua pengguna aktif dengan peran tertentu.
export async function kirim(peran, judul, isi, data = {}) {
  const snap = await db.collection('users').where('aktif', '==', true).get();
  const target = snap.docs.filter((d) => peran.includes(d.data().role));
  const token = target.flatMap((d) => (d.data().fcmTokens || []).map((t) => ({ uid: d.id, t })));
  if (!token.length) { console.log(`[notif] tidak ada token untuk ${peran}: ${judul}`); return; }
  const res = await messaging.sendEachForMulticast({
    tokens: token.map((x) => x.t),
    notification: { title: judul, body: isi },
    data,
    android: { priority: 'high', notification: { channelId: 'harga', sound: 'default' } },
  });
  // Bersihkan token yang sudah tidak berlaku
  await Promise.all(res.responses.map((r, i) => {
    const kode = r.error?.code || '';
    if (kode.includes('registration-token-not-registered') || kode.includes('invalid-argument')) {
      return db.collection('users').doc(token[i].uid).update({ fcmTokens: FieldValue.arrayRemove(token[i].t) });
    }
  }));
  console.log(`[notif] ${judul}: terkirim ${res.successCount}/${token.length}`);
}

export const SEMUA = ['admin', 'entry', 'viewer'];
export const PENGISI = ['admin', 'entry'];
