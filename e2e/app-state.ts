import { MongoClient } from "mongodb";
import { E2E_MONGODB_URI } from "./test-env";

// Sets the Cloudinary usage the app sees, and postpones its next check, so the tests
// never call Cloudinary (their keys are fake).
export const setCloudinaryUsage = async (usedPercent: number) => {
  const client = new MongoClient(E2E_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await client
      .db()
      .collection<{ _id: string }>("app_state")
      .updateOne(
        { _id: "cloudinary_usage" },
        {
          $set: {
            value: usedPercent,
            checkedAt: new Date(),
            nextCheckAt: new Date(Date.now() + 60 * 60 * 1000),
          },
        },
        { upsert: true },
      );
  } finally {
    await client.close();
  }
};
