import { downloadZip } from "client-zip";

export type Original = { title: string; format: string; url: string; createdAt: string };

// A file name for each image, safe on every system and never the same twice: "Beach.jpg",
// "Beach (2).jpg". Compared ignoring case, as macOS and Windows do.
export const zipNames = (files: Pick<Original, "title" | "format">[]) => {
  const used = new Set<string>();
  return files.map(({ title, format }) => {
    const base =
      title
        .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
        .slice(0, 100)
        .replace(/^[.\s]+|[.\s]+$/g, "") || "image";
    let name = `${base}.${format}`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n}).${format}`;
    used.add(name.toLowerCase());
    return name;
  });
};

// Runs in the browser: Cloudinary's Free plan can't make ZIPs, and going through our
// server would use up Vercel's quota. Fetches one image at a time.
export const makeZip = async (files: Original[], onFetched: (count: number) => void) => {
  const names = zipNames(files);
  const contents = async function* () {
    for (const [index, file] of files.entries()) {
      const response = await fetch(file.url);
      if (!response.ok) throw new Error(`Cloudinary answered ${response.status}`);
      const input = await response.blob();
      onFetched(index + 1);
      yield { name: names[index], lastModified: new Date(file.createdAt), input: input.stream() };
    }
  };
  // Images are compressed already, so the ZIP only stores them.
  return downloadZip(contents()).blob();
};
