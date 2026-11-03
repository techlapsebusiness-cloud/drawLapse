import { existsSync, readFileSync } from "node:fs";
import admin from "firebase-admin";
import { config } from "./config.js";

let app = null;

export function initFirebaseAdmin() {
  if (app) return app;
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const opts = { projectId: config.firebaseProjectId };
  if (credPath && existsSync(credPath)) {
    opts.credential = admin.credential.cert(JSON.parse(readFileSync(credPath, "utf8")));
  } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    opts.credential = admin.credential.cert({
      projectId: config.firebaseProjectId,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    });
  }
  app = admin.apps[0] ?? admin.initializeApp(opts);
  return app;
}

export async function verifyIdToken(bearer) {
  if (!bearer?.startsWith("Bearer ")) {
    const err = new Error("Missing bearer token");
    err.status = 401;
    throw err;
  }
  initFirebaseAdmin();
  try {
    return await admin.auth().verifyIdToken(bearer.slice(7).trim());
  } catch {
    const err = new Error("Invalid Firebase token");
    err.status = 401;
    throw err;
  }
}
