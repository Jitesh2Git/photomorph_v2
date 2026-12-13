import "server-only";
import { z } from "zod";

// Server-side settings, checked once when the server starts using them.
// A missing or malformed value fails loudly instead of breaking later.
const schema = z.object({
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://"),
  // Signs and encrypts session cookies. Generate with: openssl rand -base64 32
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  // The app's own address: http://localhost:3000 locally, the Vercel URL in production.
  BETTER_AUTH_URL: z.url(),
});

export const env = schema.parse(process.env);
