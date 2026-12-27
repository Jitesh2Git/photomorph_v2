import { execFileSync } from "node:child_process";
import { MongoClient } from "mongodb";
import { setCloudinaryUsage } from "./app-state";
import { E2E_MONGODB_URI } from "./test-env";

// Every run starts from an empty photomorph_test: drop it, then apply the
// setup steps (validators, indexes) exactly as a real database gets them.
const globalSetup = async () => {
  const client = new MongoClient(E2E_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db();
    if (db.databaseName !== "photomorph_test") {
      throw new Error(`e2e refuses to drop "${db.databaseName}": only photomorph_test`);
    }
    await db.dropDatabase();
  } finally {
    await client.close();
  }
  execFileSync("pnpm", ["db:setup"], {
    stdio: "inherit",
    env: { ...process.env, MONGODB_URI: E2E_MONGODB_URI },
  });
  await setCloudinaryUsage(0);
};

export default globalSetup;
