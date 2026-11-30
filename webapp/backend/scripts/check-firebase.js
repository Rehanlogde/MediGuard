import { deleteApp } from "firebase-admin/app";
import { getFirebaseApp, getFirebaseMessaging } from "../src/config/firebase.js";

let app;
try {
  app = getFirebaseApp();
  getFirebaseMessaging();
  // Exchange credentials with Google without logging the returned access token.
  await app.options.credential.getAccessToken();
  console.log("Firebase credentials authenticated successfully. Messaging SDK initialized; no notification sent.");
} catch {
  // SDK error objects may contain request details: never dump them.
  console.error("Firebase check failed. Check the credential path, file permissions, project ID, key validity and network access.");
  process.exitCode = 1;
} finally {
  if (app) await deleteApp(app);
}
