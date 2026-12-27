import "server-only";
import { z } from "zod";

// Server-side settings, checked once when the server starts using them.
// A missing or malformed value fails loudly instead of breaking later.
const schema = z
  .object({
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://"),
    // Signs and encrypts session cookies. Generate with: openssl rand -base64 32
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    // The app's own address: http://localhost:3000 locally, the Vercel URL in production.
    BETTER_AUTH_URL: z.url(),
    // One Cloudinary account for both environments, a key pair for each (decision 0008).
    CLOUDINARY_CLOUD_NAME: z.string().min(1, "is empty"),
    CLOUDINARY_API_KEY: z.string().regex(/^\d+$/, "must be the numeric API key"),
    CLOUDINARY_API_SECRET: z.string().min(1, "is empty"),
    // The root folder this server uses in the shared account.
    CLOUDINARY_ROOT: z.enum(["local", "prod"]),
    // Cloudinary's library reads these two on its own and can send every call, with the
    // account's keys, to another address. Only for the e2e tests' stand-in and fake keys.
    CLOUDINARY_URL: z.string().optional(),
    CLOUDINARY_API_PROXY: z.string().optional(),
    // Set by Vercel itself; missing everywhere else.
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  })
  // Keeps a local server out of production's images, and the other way round.
  .refine((e) => (e.CLOUDINARY_ROOT === "prod") === (e.VERCEL_ENV === "production"), {
    path: ["CLOUDINARY_ROOT"],
    message: 'must be "prod" on Vercel production and "local" everywhere else',
  })
  .refine(
    (e) =>
      (!e.CLOUDINARY_URL && !e.CLOUDINARY_API_PROXY) ||
      (e.CLOUDINARY_CLOUD_NAME === "e2e" && !e.VERCEL_ENV),
    { path: ["CLOUDINARY_URL"], message: "is only for the e2e tests: remove it" },
  );

export const env = schema.parse(process.env);
