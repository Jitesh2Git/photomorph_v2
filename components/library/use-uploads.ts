"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { completeUpload, requestUpload } from "@/app/library/actions";
import { postFile, UploadRefusedError } from "@/lib/post-file";
import { uploadRequestSchema } from "@/lib/validation/upload";

const AT_ONCE = 3;

export type Upload = {
  id: string;
  name: string;
  status: "waiting" | "uploading" | "checking" | "done" | "failed";
  progress: number;
  message?: string;
  // False when trying again can't help, like a file of the wrong type.
  canRetry: boolean;
};

// What a waiting or failed upload needs to run. `publicId` is set once Cloudinary has the
// file, so a retry only repeats the check and never sends the file twice.
type Job = { id: string; file: File; publicId?: string };

const describe = (file: File) => ({ fileName: file.name, size: file.size, type: file.type });

// The upload queue: a few files at a time, each signed, sent and checked.
export const useUploads = () => {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const jobs = useRef(new Map<string, Job>());
  const waiting = useRef<Job[]>([]);
  const running = useRef(0);

  const change = useCallback((id: string, changes: Partial<Upload>) => {
    setUploads((all) => all.map((one) => (one.id === id ? { ...one, ...changes } : one)));
  }, []);

  const run = useCallback(
    async (job: Job) => {
      const { id, file } = job;
      const fail = (message: string, canRetry = true) =>
        change(id, { status: "failed", message, canRetry });
      try {
        if (!job.publicId) {
          change(id, { status: "uploading", progress: 0, message: undefined });
          const form = await requestUpload(describe(file));
          if (!form.ok) return fail(form.message);
          await postFile(form, file, (progress) => change(id, { progress }));
          job.publicId = form.fields.public_id;
        }
        change(id, { status: "checking", progress: 100, message: undefined });
        const result = await completeUpload({ publicId: job.publicId, fileName: file.name });
        if (!result.ok) return fail(result.message);
        change(id, { status: "done" });
        jobs.current.delete(id); // Lets go of the file.
      } catch (error) {
        if (error instanceof UploadRefusedError) {
          fail("This file can't be used. Try a JPG, PNG, WebP or HEIC image.", false);
        } else {
          fail("The upload didn't finish. Check your connection and try again.");
        }
      }
    },
    [change],
  );

  const startWaiting = useCallback(() => {
    while (running.current < AT_ONCE) {
      const job = waiting.current.shift();
      if (!job) return;
      running.current += 1;
      run(job).finally(() => {
        running.current -= 1;
        startWaiting();
      });
    }
  }, [run]);

  const addFiles = useCallback(
    (files: Iterable<File>) => {
      const added = Array.from(files, (file): Upload => {
        const id = crypto.randomUUID();
        const checked = uploadRequestSchema.safeParse(describe(file));
        const base = { id, name: file.name, progress: 0 };
        if (!checked.success) {
          const message = checked.error.issues[0]?.message;
          return { ...base, status: "failed", message, canRetry: false };
        }
        const job = { id, file };
        jobs.current.set(id, job);
        waiting.current.push(job);
        return { ...base, status: "waiting", canRetry: true };
      });
      setUploads((all) => [...added, ...all]);
      startWaiting();
    },
    [startWaiting],
  );

  const retry = useCallback(
    (id: string) => {
      const job = jobs.current.get(id);
      if (!job) return;
      change(id, { status: "waiting", message: undefined });
      waiting.current.push(job);
      startWaiting();
    },
    [change, startWaiting],
  );

  // Only offered when nothing is on its way, so every job left is a failed one.
  const clearFinished = useCallback(() => {
    jobs.current.clear();
    setUploads((all) => all.filter((one) => one.status !== "done" && one.status !== "failed"));
  }, []);

  // Closing the tab would lose the files still on their way.
  const busy = uploads.some((one) => ["waiting", "uploading", "checking"].includes(one.status));
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  return { uploads, busy, addFiles, retry, clearFinished };
};
