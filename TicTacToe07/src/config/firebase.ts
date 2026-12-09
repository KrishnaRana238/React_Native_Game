/** Firebase Web app config is public app configuration; never put service-account credentials here. */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBO2kMhRZDGQ2NTxnE_svmq3QDij8c3E74',
  authDomain: 'tiktaktoe-6b5d9.firebaseapp.com',
  projectId: 'tiktaktoe-6b5d9',
  storageBucket: 'tiktaktoe-6b5d9.firebasestorage.app',
  messagingSenderId: '203395321517',
  appId: '1:203395321517:web:985c6aef7cd88e89648024',
  measurementId: 'G-CDS4V5W4TN',
};

export const isFirebaseConfigured = Boolean(
  FIREBASE_CONFIG.apiKey.trim() &&
  FIREBASE_CONFIG.authDomain.trim() &&
  FIREBASE_CONFIG.projectId.trim() &&
  FIREBASE_CONFIG.appId.trim() &&
  FIREBASE_CONFIG.messagingSenderId.trim() &&
  FIREBASE_CONFIG.storageBucket.trim(),
);
