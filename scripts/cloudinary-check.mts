// pnpm cloudinary:check: tests the real Cloudinary account with the keys in .env.local.
// It uploads two tiny images, checks which URLs work, prints the usage fields, then
// deletes the images. Costs a handful of transformations (1,000 = 1 credit).
// With `--ai` it tries the AI edits instead (cloudinary-ai-check.mts, about 1 credit).
// Like db-setup.mts, it runs in plain Node, so it can't import lib/cloudinary.ts.
import { existsSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { v2 as cloudinary } from "cloudinary";
import { checkAiEdits } from "./cloudinary-ai-check.mts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const setting = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set in .env.local`);
  return value;
};

if (setting("CLOUDINARY_ROOT") !== "local") {
  throw new Error('Refusing to run: CLOUDINARY_ROOT must be "local"');
}
cloudinary.config({
  cloud_name: setting("CLOUDINARY_CLOUD_NAME"),
  api_key: setting("CLOUDINARY_API_KEY"),
  api_secret: setting("CLOUDINARY_API_SECRET"),
  secure: true,
});

const ai = process.argv.indexOf("--ai");
if (ai !== -1) {
  await checkAiEdits(cloudinary, process.argv.slice(ai + 1));
  console.log(JSON.stringify(await cloudinary.api.usage(), null, 2));
  process.exit();
}

// A 64x64 plain blue PNG, made here so the repo needs no test image.
const tinyPng = () => {
  const size = 64;
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits per channel, RGB
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.concat(Array.from({ length: size }, () => Buffer.from([40, 90, 200]))),
  ]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

const file = `data:image/png;base64,${tinyPng().toString("base64")}`;
const types = ["authenticated", "upload"] as const;
const publicId = (type: string) => `local/check/${type}-${Date.now()}`;
const uploaded: { id: string; type: (typeof types)[number] }[] = [];
let failed = false;

const check = async (label: string, url: string, shouldWork: boolean) => {
  const response = await fetch(url);
  await response.arrayBuffer();
  const ok = response.ok === shouldWork;
  if (!ok) failed = true;
  const reason = response.headers.get("x-cld-error");
  console.log(
    `  ${ok ? "PASS" : "FAIL"}  ${label}: ${response.status}${reason ? ` (${reason})` : ""}, expected ${shouldWork ? "to work" : "to be refused"}`,
  );
};

try {
  const config = await cloudinary.api.config({ settings: true });
  const folderMode = config.settings?.folder_mode;
  console.log(`Folder mode: ${folderMode} (expected dynamic)`);
  if (folderMode !== "dynamic") failed = true;

  for (const type of types) {
    const id = publicId(type);
    await cloudinary.uploader.upload(file, { public_id: id, asset_folder: "local/check", type });
    uploaded.push({ id, type });

    const url = (signed: boolean, width?: number) =>
      cloudinary.url(id, {
        type,
        sign_url: signed,
        urlAnalytics: false,
        ...(width ? { transformation: { width, height: width, crop: "fill" } } : {}),
      });

    console.log(`\ntype: "${type}"`);
    // Strict transformations refuse unsigned originals of "upload" images too.
    await check("original, unsigned", url(false), false);
    await check("original, signed", url(true), true);
    // Different sizes: an edit that already exists may be served without a signature.
    await check("new edit, unsigned", url(false, 21), false);
    await check("new edit, signed", url(true, 32), true);
  }

  console.log("\nusage():");
  console.log(JSON.stringify(await cloudinary.api.usage(), null, 2));
} finally {
  for (const { id, type } of uploaded) {
    const { result } = await cloudinary.uploader.destroy(id, { type, invalidate: true });
    console.log(`Deleted ${id}: ${result}`);
  }
}

console.log(failed ? "\nSome checks FAILED." : "\nAll checks passed.");
process.exitCode = failed ? 1 : 0;
