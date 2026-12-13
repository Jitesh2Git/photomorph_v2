# 0004: Mongoose 9 and one shared MongoDB client

Date: 2026-12-13 · Status: accepted

## Context

LOCKED.md planned Mongoose 8. By the time of Phase 1 step 5, Mongoose 9 had been out for a year (9.0.0 in November 2025, 9.13.4 current) while 8.24 was still maintained. We also want Mongoose (our models) and Better Auth's MongoDB adapter to use one client, so they share one connection pool and can write in one transaction (Phase 4: the user, their credits and the ledger entry together).

## Decision

- **Mongoose 9.13.4** with the **`mongodb` 7.9.1 driver** as a direct dependency, both pinned exactly and bumped together, so there is only ever one copy of the driver.
- **One `MongoClient` per server process**, created and connected in `lib/db.ts` (`getClient()` / `getDb()`). Mongoose is attached to it with `mongoose.connection.setClient(client)` after it connects; Better Auth gets the same client in step 7.
- The cached value is the **connect promise**, dropped when the connection fails, so the next request retries with a new client.

## Why / alternatives rejected

- **Mongoose 8:** works, but it's built on driver 6.20 while Better Auth and Mongoose 9 use driver 7. On a new project there's nothing to migrate, so start on the current major. Mongoose 9's breaking changes don't touch us: it needs Node 20.19+ (we use 24), pre-hooks lose the `next()` callback (we write async hooks), callbacks and `isAsync` are gone, `FilterQuery` is now `QueryFilter` with stricter filter types, update pipelines need an opt-in, and `returnDocument` replaces `new`.
- **Attach Mongoose at import time** (`setClient` on a fresh client): Mongoose refuses a client that hasn't connected, which broke `pnpm build`.
- **Let `mongoose.connect()` or the driver connect on first use:** tested in scratch, if MongoDB is down at that moment both close their client for good, and the app stays broken until a restart (locally: Docker started after `pnpm dev`; in prod: Atlas M0 paused after 30 idle days). The retrying promise recovers without a restart.
- **Separate clients for Mongoose and Better Auth:** two pools against Atlas M0's 500 connections, and no transaction can span both.
