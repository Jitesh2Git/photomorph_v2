import "server-only";
import { type InferSchemaType, model, Schema } from "mongoose";
import {
  ALLOWED_FORMATS,
  MAX_IMAGE_BYTES,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TITLE_LENGTH,
  MAX_VERSIONS,
} from "@/lib/image-limits";

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

// One entry per edit, oldest first. Version 1 is the uploaded original.
const versionSchema = new Schema(
  {
    n: { type: Number, required: true, min: 1, validate: wholeNumber },
    op: { type: String, required: true },
    params: { type: Schema.Types.Mixed, required: true, default: () => ({}) },
    // The basic edits made on this version's file, as a Cloudinary transformation; null for
    // none.
    transformation: { type: String, default: null },
    cost: { type: Number, required: true, min: 0, default: 0, validate: wholeNumber },
    createdAt: { type: Date, required: true, default: () => new Date() },
    // The version it was made from; missing for the original.
    parent: { type: Number, min: 1, validate: wholeNumber },
    // The AI result it's built on. Missing: the image's original file.
    publicId: { type: String },
    // In pixels. Missing: the same as the original.
    width: { type: Number, min: 1, validate: wholeNumber },
    height: { type: Number, min: 1, validate: wholeNumber },
    // Only on the version that made the file `publicId`.
    format: { type: String, enum: ALLOWED_FORMATS },
    bytes: { type: Number, min: 1, max: MAX_IMAGE_BYTES, validate: wholeNumber },
  },
  // minimize: false keeps the original's empty `params`, which the database requires.
  { _id: false, minimize: false },
);

const imageSchema = new Schema(
  {
    // Always the session's user. Every query on this collection filters by it.
    ownerId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    publicId: { type: String, required: true, immutable: true },
    // Read from Cloudinary after the upload, never taken from the browser.
    format: { type: String, required: true, enum: ALLOWED_FORMATS },
    width: { type: Number, required: true, min: 1, validate: wholeNumber },
    height: { type: Number, required: true, min: 1, validate: wholeNumber },
    bytes: { type: Number, required: true, min: 1, max: MAX_IMAGE_BYTES, validate: wholeNumber },
    title: { type: String, required: true, trim: true, maxlength: MAX_TITLE_LENGTH },
    tags: {
      type: [
        {
          type: String,
          required: true,
          trim: true,
          lowercase: true,
          maxlength: MAX_TAG_LENGTH,
        },
      ],
      validate: [
        {
          validator: (tags: string[]) => tags.length <= MAX_TAGS,
          message: `Use ${MAX_TAGS} tags or fewer`,
        },
        {
          validator: (tags: string[]) => new Set(tags).size === tags.length,
          message: "Each tag can be used once",
        },
      ],
    },
    albumIds: { type: [{ type: Schema.Types.ObjectId, required: true }] },
    favourite: { type: Boolean, required: true, default: false },
    // Sharing arrives in Phase 5. Until then nothing can be saved as public.
    visibility: { type: String, required: true, enum: ["private"], default: "private" },
    currentVersion: { type: Number, required: true, min: 1, default: 1, validate: wholeNumber },
    versions: {
      type: [versionSchema],
      default: () => [{ n: 1, op: "original" }],
      validate: [
        {
          validator: (versions: unknown[]) => versions.length > 0,
          message: "An image needs its original version",
        },
        {
          validator: (versions: unknown[]) => versions.length <= MAX_VERSIONS,
          message: `An image can have up to ${MAX_VERSIONS} versions`,
        },
      ],
    },
  },
  {
    collection: "images",
    timestamps: { createdAt: true, updatedAt: false },
    // `pnpm db:setup` creates the collection and its indexes, not Mongoose.
    autoCreate: false,
    autoIndex: false,
  },
);

export type ImageFields = InferSchemaType<typeof imageSchema>;

// Hot reload runs this file again. The new model must replace the old one, which would
// silently drop any field it doesn't know.
export const ImageModel = model<ImageFields>("Image", imageSchema, undefined, {
  overwriteModels: true,
});
