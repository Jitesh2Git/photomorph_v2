// pnpm cloudinary:check --ai: tries every AI edit once on the real account, plus the cases
// the docs don't explain (docs/plans/phase-3.md, "Found out in step 1"). Costs about
// 1.1 credits of the 25 shared with production, so run it only when something changed.
// `--ai upscale fill` runs just those. Results are saved to a temporary folder to look at,
// and deleted from Cloudinary.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { v2 } from "cloudinary";

const FOLDER = "local/check";
// Cloudinary's own demo photo: a bee on a flower.
const PHOTO = "https://res.cloudinary.com/demo/image/upload";
const SMALL = `${PHOTO}/c_scale,w_400/sample.jpg`;
const LARGE = `${PHOTO}/c_scale,w_5700/q_95/sample.jpg`; // About 22 megapixels

type Source = "small" | "large" | "transparent";
type Edit = { name: string; cost: number; source: Source; edit: string; format: "jpg" | "webp" };

const jpg = (name: string, cost: number, edit: string, source: Source = "small"): Edit => ({
  name,
  cost,
  source,
  edit,
  format: "jpg",
});

// `cost` is what Cloudinary's docs say, in transformations, with the upload's own 1.
// Transparent results are WebP: a large one as PNG passes the 10 MB limit.
const EDITS: Edit[] = [
  jpg("upscale", 11, "e_upscale"),
  jpg("restore", 101, "e_gen_restore"),
  jpg("fill", 51, "ar_16:9,b_gen_fill,c_pad,w_600"),
  jpg("remove", 51, "e_gen_remove:prompt_bee;multiple_true"),
  jpg("recolor", 51, "e_gen_recolor:prompt_flower;to-color_3366cc;multiple_true"),
  jpg("object-replace", 121, "e_gen_replace:from_bee;to_red butterfly"),
  jpg("background-replace", 231, "e_gen_background_replace:prompt_a snowy mountain"),
  { ...jpg("background-remove", 76, "e_background_removal"), format: "webp" },
  // The cases the docs don't explain.
  { ...jpg("large-background-remove", 76, "e_background_removal", "large"), format: "webp" },
  jpg("large-fill", 51, "ar_16:9,b_gen_fill,c_pad", "large"),
  jpg("transparent-fill", 51, "ar_16:9,b_gen_fill,c_pad,w_600", "transparent"),
  jpg("missing-remove", 51, "e_gen_remove:prompt_bicycle"),
  jpg("missing-object-replace", 121, "e_gen_replace:from_bicycle;to_car"),
  jpg("prompt-characters", 51, "ar_16:9,b_gen_fill:prompt_l'été à-la plage,c_pad,w_600"),
];

// Cloudinary's errors can hold the API secret, so only their code and message.
const describe = (error: unknown) => {
  const found = error as {
    http_code?: number;
    message?: string;
    error?: { http_code?: number; message?: string };
  } | null;
  return `${found?.error?.http_code ?? found?.http_code ?? "?"} ${found?.error?.message ?? found?.message ?? "unknown error"}`;
};

// The photo as a phone saves it when held upright: the pixels lie on their side, and a
// note in the file (EXIF orientation 6) says to turn them.
const phonePhoto = (photo: Buffer) => {
  const exif = Buffer.from(
    "457869660000" + "4d4d002a00000008" + "0001" + "011200030000000100060000" + "00000000",
    "hex",
  );
  const header = Buffer.from([0xff, 0xe1, 0, exif.length + 2]);
  return Buffer.concat([photo.subarray(0, 2), header, exif, photo.subarray(2)]);
};

export const checkAiEdits = async (cloudinary: typeof v2, only: string[]) => {
  const names = [...EDITS.map((edit) => edit.name), "phone-photo", "preview"];
  const unknown = only.filter((name) => !names.includes(name));
  if (unknown.length > 0) {
    throw new Error(`No check called ${unknown.join(", ")}. Choose from: ${names.join(", ")}`);
  }
  const wanted = (name: string) => only.length === 0 || only.includes(name);

  const results = mkdtempSync(join(tmpdir(), "photomorph-ai-check-"));
  const uploaded: string[] = [];
  const upload = async (name: string, file: string, options: object = {}) => {
    const id = `${FOLDER}/ai-${name}-${Date.now()}`;
    uploaded.push(id); // Before the call: after a timeout the file may still arrive.
    return cloudinary.uploader.upload(file, {
      public_id: id,
      asset_folder: FOLDER,
      type: "authenticated",
      timeout: 120_000,
      ...options,
    });
  };
  // A slow edit answers "pending" without a size: ask until the file is there.
  const whenReady = async (id: string) => {
    for (let tries = 0; tries < 12; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const file = await cloudinary.api
        .resource(id, { type: "authenticated" })
        .catch((error) => ({ status: describe(error) }));
      if (file.width) return file;
      console.log(`    still waiting: ${file.status}`);
    }
    throw new Error("still pending after a minute");
  };
  const signed = (id: string, edit?: string, format?: string) =>
    cloudinary.url(id, {
      type: "authenticated",
      sign_url: true,
      urlAnalytics: false,
      format,
      ...(edit && { raw_transformation: edit }),
    });

  const uploadSource = async (source: Source) => {
    // The small photo cut to a circle is transparent around it.
    const options =
      source === "transparent" ? { format: "png", transformation: { radius: "max" } } : {};
    const file = await upload(source, source === "large" ? LARGE : SMALL, options);
    console.log(`  source ${source}: ${file.width}x${file.height}, ${file.bytes} bytes`);
    return file.public_id as string;
  };
  const sources: Partial<Record<Source, Promise<string>>> = {};
  const sourceOf = (source: Source) => {
    sources[source] ??= uploadSource(source);
    return sources[source];
  };

  try {
    const chosen = EDITS.filter((edit) => wanted(edit.name));
    const cost = chosen.reduce((sum, edit) => sum + edit.cost, 0);
    console.log(`AI edits: ${chosen.length}, about ${cost} transformations (1,000 = 1 credit)`);
    const tryEdit = async ({ name, source, edit, format }: Edit) => {
      const from = signed(await sourceOf(source));
      const start = Date.now();
      const seconds = () => `${((Date.now() - start) / 1000).toFixed(1)} s`;
      try {
        let file = await upload(name, from, {
          format,
          transformation: { raw_transformation: edit },
        });
        if (file.status === "pending") {
          console.log(`  ${name}: ${seconds()}, pending (${Object.keys(file).join(", ")})`);
          file = await whenReady(uploaded.find((id) => id.includes(`/ai-${name}-`)) ?? "");
        }
        console.log(
          `  ${name}: ${seconds()}, ${file.width}x${file.height} ${file.format}, ${file.bytes} bytes`,
        );
        const image = await fetch(signed(file.public_id));
        writeFileSync(join(results, `${name}.${format}`), Buffer.from(await image.arrayBuffer()));
      } catch (error) {
        console.log(`  ${name}: ${seconds()}, refused: ${describe(error)}`);
      }
    };
    // Side by side, a few at a time: Cloudinary does the work, not this computer.
    const waiting = [...chosen];
    const worker = async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) await tryEdit(next);
    };
    await Promise.all(Array.from({ length: 4 }, worker));

    if (wanted("phone-photo")) {
      const photo = Buffer.from(await (await fetch(SMALL)).arrayBuffer());
      const file = await upload(
        "phone",
        `data:image/jpeg;base64,${phonePhoto(photo).toString("base64")}`,
      );
      const { eager } = await cloudinary.uploader.explicit(file.public_id, {
        type: "authenticated",
        eager: [{ width: 1200, height: 1200, crop: "limit" }],
      });
      console.log(
        `  phone-photo: reported as ${file.width}x${file.height}, shown as ${eager[0].width}x${eager[0].height}`,
      );
    }

    // A preview made by `explicit` must not be made (and counted) again when it's shown.
    // The address has to end in the same format, or Cloudinary sees another file.
    if (wanted("preview")) {
      const id = await sourceOf("small");
      const edit = "a_90/c_limit,h_1200,w_1200/f_webp,q_auto";
      const count = async () =>
        (await cloudinary.api.resource(id, { type: "authenticated" })).derived.length;
      await cloudinary.uploader.explicit(id, {
        type: "authenticated",
        eager: [{ raw_transformation: edit }],
      });
      const made = await count();
      await (await fetch(signed(id, edit, "webp"))).arrayBuffer();
      console.log(`  preview: ${made} derived after explicit, ${await count()} after showing it`);
    }
    console.log(`Results to look at: ${results}`);
  } finally {
    const remove = async (id: string) => {
      const { result } = await cloudinary.uploader
        .destroy(id, { type: "authenticated", invalidate: true })
        .catch((error) => ({ result: describe(error) }));
      if (result !== "ok" && result !== "not found") console.log(`NOT deleted, ${id}: ${result}`);
    };
    await Promise.all(uploaded.map(remove));
  }
};
