import "server-only";
import { type InferSchemaType, model, Schema } from "mongoose";
import { MAX_ALBUM_NAME_LENGTH } from "@/lib/image-limits";

// An album is only a name: images point to it with `albumIds`, so one image can be in
// several albums. Names are unique per owner, ignoring case (index in 005-albums).
const albumSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: MAX_ALBUM_NAME_LENGTH },
  },
  {
    collection: "albums",
    timestamps: { createdAt: true, updatedAt: false },
    autoCreate: false,
    autoIndex: false,
  },
);

export type AlbumFields = InferSchemaType<typeof albumSchema>;

// Hot reload runs this file again. The new model must replace the old one, which would
// silently drop any field it doesn't know.
export const AlbumModel = model<AlbumFields>("Album", albumSchema, undefined, {
  overwriteModels: true,
});
