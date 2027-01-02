import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

const optionalString = { bsonType: ["string", "null"] };

// Credits (decision 0011): the balance on `users`, and `credit_ledger` with one entry per
// change (models/credit-entry.ts).
export const step: SetupStep = {
  version: 9,
  name: "credits",
  up: async (db) => {
    // A new validator replaces the old one, so the rest is repeated from 002-username.
    await setValidator(db, "users", {
      bsonType: "object",
      required: ["name", "email", "emailVerified", "createdAt", "updatedAt"],
      properties: {
        name: { bsonType: "string" },
        email: { bsonType: "string", pattern: "^[^A-Z]+@[^A-Z]+$" },
        emailVerified: { bsonType: "bool" },
        image: optionalString,
        username: { bsonType: "string", pattern: "^[a-z0-9_.]{3,30}$" },
        // Missing until the user gets the free credits. Never below zero.
        credits: { bsonType: "int", minimum: 0 },
        createdAt: { bsonType: "date" },
        updatedAt: { bsonType: "date" },
      },
    });

    await setValidator(db, "credit_ledger", {
      bsonType: "object",
      required: ["userId", "delta", "reason", "balanceAfter", "createdAt"],
      properties: {
        userId: { bsonType: "objectId" },
        delta: { bsonType: "int", not: { enum: [0] } },
        reason: { enum: ["signup", "purchase", "transform", "admin"] },
        balanceAfter: { bsonType: "int", minimum: 0 },
        createdAt: { bsonType: "date" },
        imageId: { bsonType: "objectId" },
        n: { bsonType: "int", minimum: 1 },
        op: { bsonType: "string", minLength: 1 },
        // Test mode only: a live payment's id starts with "cs_live_".
        stripeSessionId: { bsonType: "string", pattern: "^cs_test_" },
        packId: { bsonType: "string", minLength: 1 },
      },
      // What each reason must say, and whether it adds or takes credits.
      oneOf: [
        { properties: { reason: { enum: ["signup"] }, delta: { minimum: 1 } } },
        {
          required: ["stripeSessionId", "packId"],
          properties: { reason: { enum: ["purchase"] }, delta: { minimum: 1 } },
        },
        {
          required: ["imageId", "n", "op"],
          properties: { reason: { enum: ["transform"] }, delta: { maximum: -1 } },
        },
        { properties: { reason: { enum: ["admin"] } } },
      ],
    });

    const ledger = db.collection("credit_ledger");
    // A payment counts once, however often Stripe reports it.
    await ledger.createIndex(
      { stripeSessionId: 1 },
      { unique: true, partialFilterExpression: { stripeSessionId: { $exists: true } } },
    );
    // The free credits come once per user.
    await ledger.createIndex(
      { userId: 1 },
      { unique: true, partialFilterExpression: { reason: "signup" } },
    );
    // The history, newest first. `_id` breaks ties, as in 004-images.
    await ledger.createIndex({ userId: 1, createdAt: -1, _id: -1 });
  },
};
