import "server-only";
import { Types } from "mongoose";
import { getClient, getDb } from "@/lib/db";
import { CreditEntryModel } from "@/models/credit-entry";

// The only file that changes credits (decision 0011). The balance is `users.credits`, which
// Better Auth doesn't know about, so no request to it can read or set it. Every change is
// saved together with its entry in `credit_ledger`, or not at all.
const FREE_CREDITS = 15;

type UserCredits = { _id: Types.ObjectId; credits?: number };

const usersCollection = async () => (await getDb()).collection<UserCredits>("users");

// Gives a user the free credits, unless they already had them. Safe to call any number of
// times, also at the same moment.
export const giveFreeCredits = async (userId: string) => {
  const client = await getClient();
  const users = await usersCollection();
  const _id = new Types.ObjectId(userId);
  await client.withSession((session) =>
    session.withTransaction(async () => {
      const { modifiedCount } = await users.updateOne(
        { _id, credits: { $exists: false } },
        { $set: { credits: FREE_CREDITS } },
        { session },
      );
      // They had them already, or the account is gone.
      if (modifiedCount === 0) return;
      await CreditEntryModel.create(
        [{ userId: _id, delta: FREE_CREDITS, reason: "signup", balanceAfter: FREE_CREDITS }],
        { session },
      );
    }),
  );
};

// A user's balance. Gives the free credits first to a user from before credits existed, or
// one whose sign-up couldn't.
export const getCredits = async (userId: string) => {
  const users = await usersCollection();
  const read = () =>
    users.findOne({ _id: new Types.ObjectId(userId) }, { projection: { credits: 1 } });
  const user = await read();
  if (!user) return 0;
  if (user.credits !== undefined) return user.credits;
  await giveFreeCredits(userId);
  return (await read())?.credits ?? 0;
};

// Only for deleting an account (lib/account-cleanup.ts, lib/auth.ts).
export const deleteCreditHistory = async (userId: string) => {
  await getClient();
  await CreditEntryModel.deleteMany({ userId });
};
