import "server-only";
import { type InferSchemaType, type Model, model, models, Schema } from "mongoose";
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

export const AlbumModel =
  (models.Album as Model<AlbumFields> | undefined) ?? model<AlbumFields>("Album", albumSchema);
