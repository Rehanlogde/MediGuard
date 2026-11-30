import "./env.js";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

const appName = "mediguard-push";

// Lazy initialization keeps existing API routes usable without Firebase setup.
// Credential contents stay in ADC, never in source or responses.
export function getFirebaseApp() {
  const existing = getApps().find((app) => app.name === appName);
  if (existing) return existing;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Set FIREBASE_PROJECT_ID in backend/.env.");
  return initializeApp(
    { credential: applicationDefault(), projectId },
    appName,
  );
}

export function getFirebaseMessaging() {
  return getMessaging(getFirebaseApp());
}
