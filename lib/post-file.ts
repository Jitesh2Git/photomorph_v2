// Browser only: posts one file with its signed form to Cloudinary. XMLHttpRequest rather
// than fetch, because fetch can't report upload progress.
type SignedForm = { url: string; fields: Record<string, string | number | boolean> };

export class UploadRefusedError extends Error {}

export const postFile = (
  { url, fields }: SignedForm,
  file: File,
  onProgress: (percent: number) => void,
) =>
  new Promise<void>((resolve, reject) => {
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) body.append(name, String(value));
    body.append("file", file);

    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      // 400: Cloudinary looked at the file and won't take it (wrong format, damaged).
      else if (request.status === 400) reject(new UploadRefusedError());
      else reject(new Error(`Upload failed with status ${request.status}`));
    };
    request.onerror = () => reject(new Error("Network error"));
    request.send(body);
  });
