import { z } from "zod";
import { aiEditSchema } from "@/lib/transforms/ai";
import { basicEditSchema } from "@/lib/transforms/basic";
import { exportSchema } from "@/lib/transforms/export";
import { objectIdSchema } from "@/lib/validation/library";

const versionNumber = z.number().int().min(1);

export const goToVersionSchema = z.object({ id: objectIdSchema, n: versionNumber });

// `from` is the version being edited.
export const saveBasicEditSchema = z.object({
  id: objectIdSchema,
  from: versionNumber,
  edit: basicEditSchema,
});

export const runAiEditSchema = saveBasicEditSchema.extend({ edit: aiEditSchema });

export const exportVersionSchema = goToVersionSchema.extend({ options: exportSchema });

export type ExportVersionValues = z.infer<typeof exportVersionSchema>;
export type RunAiEditValues = z.infer<typeof runAiEditSchema>;
export type SaveBasicEditValues = z.infer<typeof saveBasicEditSchema>;
