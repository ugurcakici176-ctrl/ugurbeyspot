import {
  applicationDefault,
  getApp,
  getApps,
  initializeApp,
  type App,
  type AppOptions,
} from "firebase-admin/app";

import {
  getAuth,
  type Auth,
} from "firebase-admin/auth";

import {
  getFirestore,
  type Firestore,
} from "firebase-admin/firestore";

import {
  getStorage,
  type Storage,
} from "firebase-admin/storage";

const ADMIN_APP_NAME = "ugurbey-server";

const EMULATOR_PROJECT_ID = "demo-ugurbeyspot";

/**
 * Emülatör modu: Admin SDK, FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST /
 * FIREBASE_STORAGE_EMULATOR_HOST tanımlıyken kendiliğinden emülatöre bağlanır.
 * Bu modda kimlik bilgisi (applicationDefault) istenmez ve proje kimliği
 * her zaman demo-ugurbeyspot olur; canlı projeye erişim mümkün değildir.
 */
export function isAdminEmulatorMode(): boolean {
  return Boolean(
    process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === "1",
  );
}

function resolveProjectId(): string | undefined {
  if (isAdminEmulatorMode()) {
    return EMULATOR_PROJECT_ID;
  }

  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  );
}

function getOrCreateAdminApp(): App {
  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);

  if (existing) {
    return getApp(ADMIN_APP_NAME);
  }

  const options: AppOptions = isAdminEmulatorMode()
    ? {}
    : {
        credential: applicationDefault(),
      };

  const projectId = resolveProjectId();

  if (projectId) {
    options.projectId = projectId;
  }

  if (isAdminEmulatorMode()) {
    options.storageBucket = `${EMULATOR_PROJECT_ID}.appspot.com`;
  }

  return initializeApp(options, ADMIN_APP_NAME);
}

export function getAdminDb(): Firestore {
  return getFirestore(getOrCreateAdminApp());
}

export function getAdminAuth(): Auth {
  return getAuth(getOrCreateAdminApp());
}

export function getAdminStorage(): Storage {
  return getStorage(getOrCreateAdminApp());
}
