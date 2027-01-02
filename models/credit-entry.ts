import "server-only";
import { type InferSchemaType, model, Schema } from "mongoose";

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

export const CREDIT_REASONS = ["signup", "purchase", "transform", "admin"] as const;

// One change to a user's credits (decision 0011). Never edited: every field is immutable.
// The database also checks that each reason has its own fields (009-credits).
const creditEntrySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    // Above zero when credits were added, below when they were spent.
    delta: {
      type: Number,
      required: true,
      immutable: true,
      validate: [
        wholeNumber,
        { validator: (delta: number) => delta !== 0, message: "{PATH} can't be 0" },
      ],
    },
    reason: { type: String, required: true, immutable: true, enum: CREDIT_REASONS },
    balanceAfter: {
      type: Number,
      required: true,
      immutable: true,
      min: 0,
      validate: wholeNumber,
    },
    // For "transform": the image, its new version and the edit.
    imageId: { type: Schema.Types.ObjectId, immutable: true },
    n: { type: Number, immutable: true, min: 1, validate: wholeNumber },
    op: { type: String, immutable: true },
    // For "purchase".
    stripeSessionId: { type: String, immutable: true },
    packId: { type: String, immutable: true },
  },
  {
    collection: "credit_ledger",
    timestamps: { createdAt: true, updatedAt: false },
    autoCreate: false,
    autoIndex: false,
  },
);

export type CreditEntryFields = InferSchemaType<typeof creditEntrySchema>;

// Hot reload runs this file again. The new model must replace the old one, which would
// silently drop any field it doesn't know.
export const CreditEntryModel = model<CreditEntryFields>(
  "CreditEntry",
  creditEntrySchema,
  undefined,
  { overwriteModels: true },
);
