// pnpm db:setup: applies the numbered steps in scripts/db-setup/ that haven't run
// yet on this database, in order, and records each in `schema_versions`.
// Runs with Node's built-in TypeScript support (no build step), so imports use
// `.mts` extensions and it can't use the app's `@/` imports or `server-only`.
import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";
import { step as auth } from "./db-setup/001-auth.mts";
import { step as username } from "./db-setup/002-username.mts";
import { step as rateLimits } from "./db-setup/003-rate-limits.mts";
import { step as images } from "./db-setup/004-images.mts";
import { step as albums } from "./db-setup/005-albums.mts";
import { step as appState } from "./db-setup/006-app-state.mts";
import { step as userRateLimits } from "./db-setup/007-user-rate-limits.mts";
import { step as imageVersions } from "./db-setup/008-image-versions.mts";
import { step as credits } from "./db-setup/009-credits.mts";
import type { SetupStep } from "./db-setup/lib.mts";

const steps: SetupStep[] = [
  auth,
  username,
  rateLimits,
  images,
  albums,
  appState,
  userRateLimits,
  imageVersions,
  credits,
];

// The shell's MONGODB_URI wins over .env.local (loadEnvFile doesn't override).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is not set (copy .env.example to .env.local)");

const ALLOWED_DATABASES = ["photomorph", "photomorph_test"];

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
try {
  const db = client.db();
  if (!ALLOWED_DATABASES.includes(db.databaseName)) {
    throw new Error(
      `Refusing to set up "${db.databaseName}": expected one of ${ALLOWED_DATABASES.join(", ")}`,
    );
  }

  const versions = db.collection<{ version: number; name: string; appliedAt: Date }>(
    "schema_versions",
  );
  await versions.createIndex({ version: 1 }, { unique: true });
  const applied = new Set((await versions.find().toArray()).map((v) => v.version));

  console.log(`db:setup on "${db.databaseName}"`);
  for (const step of steps.toSorted((a, b) => a.version - b.version)) {
    const label = `${String(step.version).padStart(3, "0")}-${step.name}`;
    if (applied.has(step.version)) {
      console.log(`  skip   ${label} (already applied)`);
      continue;
    }
    await step.up(db);
    await versions.insertOne({ version: step.version, name: step.name, appliedAt: new Date() });
    console.log(`  apply  ${label}`);
  }
  console.log("Done.");
} finally {
  await client.close();
}
