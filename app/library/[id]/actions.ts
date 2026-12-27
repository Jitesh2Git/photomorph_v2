"use server";

import { applyBasicEdit } from "@/lib/edits";
import { goToVersion } from "@/lib/images";
import { runAction } from "@/lib/run-action";
import {
  goToVersionSchema,
  type SaveBasicEditValues,
  saveBasicEditSchema,
} from "@/lib/validation/editor";

export const goToVersionAction = async (input: { id: string; n: number }) =>
  runAction(goToVersionSchema, input, (userId, { id, n }) => goToVersion(userId, id, n));

export const saveBasicEditAction = async (input: SaveBasicEditValues) =>
  runAction(saveBasicEditSchema, input, (userId, { id, from, edit }) =>
    applyBasicEdit(userId, id, from, edit),
  );
