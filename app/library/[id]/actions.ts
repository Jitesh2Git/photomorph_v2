"use server";

import { goToVersion } from "@/lib/images";
import { runAction } from "@/lib/run-action";
import { goToVersionSchema } from "@/lib/validation/library";

export const goToVersionAction = async (input: { id: string; n: number }) =>
  runAction(goToVersionSchema, input, (userId, { id, n }) => goToVersion(userId, id, n));
