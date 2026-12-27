"use server";

import { applyAiEdit } from "@/lib/ai-edits";
import { applyBasicEdit } from "@/lib/edits";
import { goToVersion } from "@/lib/images";
import { runAction } from "@/lib/run-action";
import {
  goToVersionSchema,
  type RunAiEditValues,
  runAiEditSchema,
  type SaveBasicEditValues,
  saveBasicEditSchema,
} from "@/lib/validation/editor";

export const goToVersionAction = async (input: { id: string; n: number }) =>
  runAction(goToVersionSchema, input, (userId, { id, n }) => goToVersion(userId, id, n));

export const saveBasicEditAction = async (input: SaveBasicEditValues) =>
  runAction(saveBasicEditSchema, input, (userId, { id, from, edit }) =>
    applyBasicEdit(userId, id, from, edit),
  );

export const runAiEditAction = async (input: RunAiEditValues) =>
  runAction(runAiEditSchema, input, (userId, { id, from, edit }) =>
    applyAiEdit(userId, id, from, edit),
  );
