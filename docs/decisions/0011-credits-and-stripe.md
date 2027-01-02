# 0011: How credits are given, charged and bought

Date: 2027-01-02 · Status: accepted

## Context

Phase 4 adds credits and Stripe test payments. LOCKED.md says what they cost and that only a successful edit is charged. It doesn't say what happens to users from before this phase, when a balance runs out during an edit, or when an account is deleted.

## Decision

- **Free credits:** every user gets 15 once, users from before Phase 4 too.
- **Charging:** the app checks the balance before an AI edit. When the edit has worked, the new version, the charge and the ledger entry are saved in one transaction.
- **If the credits were spent meanwhile** (a second tab), the result is thrown away and nothing is charged.
- **The daily AI limits stay the same for buyers.** The credits page says so before they buy.
- **Only the signed webhook adds bought credits.** Starting a checkout is limited to 10 per 10 minutes per user.
- **Deleting an account** deletes its credits and history, bought credits too, after a warning.
- **Stripe:** one account, never activated for real payments, with one sandbox for local and one for production. The app refuses to start with a live key.

## Why / alternatives rejected

- **Taking credits first and giving them back on failure:** a server that stops halfway would keep them, and it breaks "charged only when the transform succeeds".
- **Also adding credits when the user comes back from Stripe,** as Stripe suggests: a second way to get credits. A webhook that failed for good can be resent from Stripe's dashboard.
- **Higher daily limits for buyers:** could use up the free Cloudinary quota for everyone.
- **Better Auth's Stripe plugin:** it's mainly for subscriptions.
- **Accepted:** an edit thrown away still used some of Cloudinary's quota. It was counted in the daily limits.
