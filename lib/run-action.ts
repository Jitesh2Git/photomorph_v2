import "server-only";
import { refresh } from "next/cache";
import type { z } from "zod";
import { getUserId } from "@/lib/session";

// What most server actions do: check the session, check the input, do the work for that
// user, and refresh the page if it worked. Not in a "use server" file, so it's not an
// endpoint itself.
export const runAction = async <Schema extends z.ZodType, Result extends { ok: boolean }>(
  schema: Schema,
  input: unknown,
  work: (userId: string, values: z.output<Schema>) => Promise<Result>,
) => {
  const userId = await getUserId();
  if (!userId) return { ok: false as const, message: "Your session has ended. Sign in again." };

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const result = await work(userId, parsed.data);
  if (result.ok) refresh();
  return result;
};
