import { z } from "zod";
import { basicEditSchema } from "@/lib/transforms/basic";
import { objectIdSchema } from "@/lib/validation/library";

const versionNumber = z.number().int().min(1);

export const goToVersionSchema = z.object({ id: objectIdSchema, n: versionNumber });

// `from` is the version being edited.
export const saveBasicEditSchema = z.object({
  id: objectIdSchema,
  from: versionNumber,
  edit: basicEditSchema,
});

export type SaveBasicEditValues = z.infer<typeof saveBasicEditSchema>;
