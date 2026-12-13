import "server-only";
import { z } from "zod";

// Server-side settings, checked once when the server starts using them.
// A missing or malformed value fails loudly instead of breaking later.
const schema = z.object({
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://"),
});

export const env = schema.parse(process.env);
