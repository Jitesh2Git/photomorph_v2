# 0002: Keep MongoDB

Date: 2026-12-13 · Status: accepted

## Context

v1 used MongoDB with Mongoose. devsbucket-v2 was a Postgres project. The rebuild could switch to SQL or stay on Mongo.

## Decision

Keep MongoDB: Atlas M0 in production, Docker `mongodb/mongodb-atlas-local` on the Mac, Mongoose with `InferSchemaType` for types, and Better Auth's MongoDB adapter. Use what a document database is good at:

- **Embedded documents:** an image's version history lives inside the image document (`versions[]`), and so does a recipe's list of steps. Reading an image and its history is one read.
- **Atomic updates:** credits change with a conditional `$inc` (`{ credits: { $gte: cost } }` in the filter), so the balance can never go below zero and two requests can't spend the same credits.
- **Transactions:** the balance change and its `credit_ledger` entry are written in one multi-document transaction (free on Atlas M0 and on the local replica set).
- **Database-level rules:** `$jsonSchema` validators, unique indexes (`stripeSessionId`, `username`, one like per user and image) and TTL indexes (expired sessions), created by a versioned setup script that runs in CI.
- **Atlas Search** for the community search, which also runs in the local image.

## Why / alternatives rejected

- **The user knows Mongo well** and wants one project that isn't SQL, after devsbucket-v2 on Postgres.
- **Postgres (Neon or Supabase free):** would work, but repeats devsbucket and adds a migration from v1's model for no gain.
- **Plain `mongodb` driver without Mongoose:** fewer layers, but Mongoose's schemas and `InferSchemaType` give typed models with little code. The database validators stay the final check either way.
- **Risk:** Atlas M0 has no backups and pauses after 30 idle days. Acceptable for a demo; the 512 MB limit gets a hard stop in the app.
