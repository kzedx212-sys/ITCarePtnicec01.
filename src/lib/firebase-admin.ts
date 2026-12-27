import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      credential: cert(
        JSON.parse(process.env['FIREBASE_SERVICE_ACCOUNT']!)
      ),
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);
