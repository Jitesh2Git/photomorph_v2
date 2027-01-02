import { createServer, type IncomingMessage } from "node:http";
import type { Page } from "@playwright/test";
import { v2 as cloudinary } from "cloudinary";
import { STUB_KEYS, STUB_PORT } from "./test-env";

// A stand-in for Cloudinary: just the calls the app makes, on made-up files kept in memory.
// Like the real one, it checks the signature of every upload and the keys of every call.
type Asset = { public_id: string; asset_folder: string; format: string; bytes: number };

const PIXEL = Buffer.from("R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", "base64");
const API = `/v1_1/${STUB_KEYS.cloudName}`;

const formatOf = (content: Buffer) => {
  if (content.subarray(0, 3).toString() === "GIF") return "gif";
  return content.subarray(1, 4).toString() === "PNG" ? "png" : "jpg";
};

const readBody = async (request: IncomingMessage) => {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part);
  return Buffer.concat(parts);
};

const parseForm = (body: Buffer, contentType: string) =>
  new Response(new Uint8Array(body), { headers: { "content-type": contentType } }).formData();

export class CloudinaryStub {
  readonly assets = new Map<string, Asset>();
  // The transformation of every preview and export the app asked for, whether they fail, and
  // how large an export is said to be.
  readonly previews: string[] = [];
  exportBytes = 1_500_000;
  // Exports deleted again, as "<transformation>/<format>".
  readonly deletedExports: string[] = [];
  failPreviews = false;
  // AI edits: the transformation of every one, how the next ones end, and how many of the
  // 15 monthly background removals are used.
  readonly aiEdits: string[] = [];
  aiAnswer: "done" | "pending" | "refused" | "broken" = "done";
  backgroundRemovals = 0;
  private readonly server = createServer(async (request, response) => {
    const { status, json } = await this.answer(request).catch((error) => ({
      status: 500,
      json: { error: { message: String(error) } },
    }));
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(json));
  });

  start = () =>
    new Promise<void>((resolve, reject) => {
      this.server.once("error", reject).listen(STUB_PORT, "127.0.0.1", resolve);
    });

  stop = () =>
    new Promise<void>((resolve) => {
      this.server.close(() => resolve());
      this.server.closeAllConnections();
    });

  // What the browser sends to Cloudinary itself: uploads, and requests for images.
  connect = async (page: Page) => {
    await page.route("https://api.cloudinary.com/**", async (route) => {
      const request = route.request();
      const body = request.postDataBuffer() ?? Buffer.alloc(0);
      const form = await parseForm(body, request.headers()["content-type"] ?? "");
      await route.fulfill(this.upload(form, await this.contentOf(form)));
    });
    await page.route("https://res.cloudinary.com/**", (route) => {
      const url = decodeURIComponent(route.request().url());
      const exists = [...this.assets.keys()].some((id) => url.includes(id));
      return exists && url.includes("/authenticated/s--")
        ? route.fulfill({
            contentType: "image/gif",
            headers: { "access-control-allow-origin": "*" },
            body: PIXEL,
          })
        : route.fulfill({ status: 404 });
    });
  };

  private contentOf = async (form: FormData) => {
    const file = form.get("file");
    return file instanceof File ? Buffer.from(await file.arrayBuffer()) : Buffer.alloc(0);
  };

  private upload = (form: FormData, content: Buffer, format = formatOf(content)) => {
    const {
      file: _,
      signature,
      api_key,
      ...signed
    } = Object.fromEntries(form) as Record<string, string>;
    const expected = cloudinary.utils.api_sign_request(signed, STUB_KEYS.apiSecret);
    if (api_key !== STUB_KEYS.apiKey || signature !== expected) {
      return { status: 401, json: { error: { message: "Invalid Signature" } } };
    }
    const asset = {
      public_id: signed.public_id ?? "",
      asset_folder: signed.asset_folder ?? "",
      // Reported, not refused (the real one would refuse it), to test the app's own check.
      format,
      bytes: content.length || 1,
      width: 80,
      height: 60,
    };
    this.assets.set(asset.public_id, asset);
    return { status: 200, json: asset };
  };

  // An AI edit: an upload whose `file` is the signed address of a version. Like the real
  // one, it needs a valid signature and an existing source.
  private aiEdit = (form: FormData) => {
    const source = decodeURIComponent(String(form.get("file")));
    const [, edits, publicId] =
      source.match(/\/authenticated\/s--[^/]+--\/(?:(.+)\/)?v1\/(.+)$/) ?? [];
    const signed = cloudinary.url(publicId ?? "", {
      cloud_name: STUB_KEYS.cloudName,
      api_secret: STUB_KEYS.apiSecret,
      ...{ type: "authenticated", sign_url: true, secure: true, urlAnalytics: false },
      ...(edits && { raw_transformation: edits }),
    });
    if (decodeURIComponent(signed) !== source || !this.assets.has(publicId ?? "")) {
      return { status: 401, json: { error: { message: "Source not found" } } };
    }
    this.aiEdits.push(String(form.get("transformation")));
    const error = (status: number) => ({ status, json: { error: { message: this.aiAnswer } } });
    // Like the real one, it refuses to replace what isn't in the picture.
    if (this.aiAnswer === "refused" || this.aiEdits.at(-1)?.includes("from_unicorn")) {
      return error(400);
    }
    // The worst case: it fails, but the file is there.
    // Like the real one: a source that's allowed as it is (a JPG here) keeps its format,
    // whatever `format` asks for.
    const allowed = String(form.get("allowed_formats")).split(",");
    const format = allowed.includes("jpg") ? "jpg" : String(form.get("format"));
    const result = this.upload(form, Buffer.alloc(0), format);
    if (this.aiAnswer === "broken") return error(500);
    return this.aiAnswer === "pending" && result.status === 200
      ? { status: 200, json: { status: "pending", public_id: form.get("public_id") } }
      : result;
  };

  // Makes a preview of a file (`eager`), like uploader.explicit.
  private explicit = (form: FormData | URLSearchParams) => {
    const { signature, api_key, ...signed } = Object.fromEntries(form) as Record<string, string>;
    const expected = cloudinary.utils.api_sign_request(signed, STUB_KEYS.apiSecret);
    if (api_key !== STUB_KEYS.apiKey || signature !== expected) {
      return { status: 401, json: { error: { message: "Invalid Signature" } } };
    }
    if (!this.assets.has(signed.public_id ?? "") || signed.type !== "authenticated") {
      return { status: 404, json: { error: { message: "Not found" } } };
    }
    if (this.failPreviews) return { status: 200, json: { eager: [{ status: "failed" }] } };
    this.previews.push(signed.eager ?? "");
    return {
      status: 200,
      json: {
        eager: [{ transformation: signed.eager, width: 80, height: 60, bytes: this.exportBytes }],
      },
    };
  };

  private delete = (ids: string[]) =>
    Object.fromEntries(
      ids.map((id) => [id, this.assets.delete(id) ? "deleted" : "not_found"] as const),
    );

  private answer = async (request: IncomingMessage): Promise<{ status: number; json: unknown }> => {
    const url = new URL(request.url ?? "", "http://stub");
    const path = decodeURIComponent(url.pathname);
    const body = await readBody(request);
    const notFound = { status: 404, json: { error: { message: "Not found" } } };

    // The server's own uploads: `file` is the address to import.
    if (path === `${API}/image/upload`) {
      const form = await parseForm(body, request.headers["content-type"] ?? "");
      if (String(form.get("file")).includes("missing")) return notFound;
      if (form.has("transformation")) return this.aiEdit(form);
      return this.upload(form, Buffer.alloc(0));
    }
    const readForm = async () =>
      request.headers["content-type"]?.startsWith("multipart")
        ? await parseForm(body, request.headers["content-type"])
        : new URLSearchParams(body.toString());
    if (path === `${API}/image/explicit`) return this.explicit(await readForm());
    if (path === `${API}/image/destroy`) {
      const form = await readForm();
      const id = String(form.get("public_id"));
      return { status: 200, json: { result: this.assets.delete(id) ? "ok" : "not found" } };
    }

    // The Admin API.
    const keys = Buffer.from(`${STUB_KEYS.apiKey}:${STUB_KEYS.apiSecret}`).toString("base64");
    if (request.headers.authorization !== `Basic ${keys}`) return { status: 401, json: {} };
    if (path === `${API}/usage`)
      return {
        status: 200,
        json: {
          credits: { used_percent: 1 },
          cloudinary_ai: { usage: this.backgroundRemovals, limit: 15 },
        },
      };

    const resources = `${API}/resources/image/authenticated`;
    if (request.method === "GET" && path.startsWith(`${resources}/`)) {
      const asset = this.assets.get(path.slice(resources.length + 1));
      return asset ? { status: 200, json: asset } : notFound;
    }
    if (request.method === "DELETE" && path === resources) {
      const query = new URLSearchParams(`${url.searchParams}&${body}`);
      // Only a file made from an image, not the image itself.
      if (query.get("keep_original") === "true") {
        this.deletedExports.push(query.get("transformations") ?? "");
        return { status: 200, json: { deleted: {} } };
      }
      const prefix = query.get("prefix");
      const ids = prefix
        ? [...this.assets.keys()].filter((id) => id.startsWith(prefix))
        : [...query].filter(([name]) => name.startsWith("public_ids")).map(([, id]) => id);
      return { status: 200, json: { deleted: this.delete(ids) } };
    }
    return notFound;
  };
}
