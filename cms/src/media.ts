/** Media library: files live under media/ in their own bucket and are uploaded straight from the browser. */
import { randomBytes } from "node:crypto";
import { DeleteObjectCommand, paginateListObjectsV2, type S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { HttpError, slugify } from "./model.ts";

export interface MediaItem {
  key: string;
  url: string;
  size: number;
  uploadedAt: string;
}
export interface Upload {
  /** Where and with which form fields the browser posts the file. */
  post: { url: string; fields: Record<string, string> };
  url: string;
}
export interface Media {
  list(): Promise<MediaItem[]>;
  startUpload(filename: string): Promise<Upload>;
  delete(key: string): Promise<void>;
}

/** The type comes from the extension, never from the browser, so nothing can be served as HTML. */
const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif",
  svg: "image/svg+xml", ico: "image/x-icon", pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm",
  mp3: "audio/mpeg", woff2: "font/woff2", css: "text/css", js: "text/javascript", json: "application/json",
  csv: "text/csv", txt: "text/plain", zip: "application/zip",
};

export function mediaTarget(filename: string, now = new Date()) {
  const dot = filename.lastIndexOf(".");
  const ext = filename.slice(dot + 1).toLowerCase();
  const type = dot > 0 && Object.hasOwn(TYPES, ext) ? TYPES[ext]! : undefined;
  if (!type) throw new HttpError(400, `file type not allowed; use one of ${Object.keys(TYPES).join(", ")}`);
  const name = slugify(filename.slice(0, dot)).slice(0, 80) || "file";
  const key = `media/${now.toISOString().slice(0, 7).replace("-", "/")}/${randomBytes(4).toString("hex")}-${name}.${ext}`;
  return { key, type };
}

export const MEDIA_CACHE = "public, max-age=31536000, immutable"; // keys are never reused
export const isMediaKey = (key: string) => /^media\/\d{4}\/\d{2}\/[a-z0-9-]+\.[a-z0-9]+$/.test(key);

export class S3Media implements Media {
  constructor(
    private s3: S3Client,
    private bucket: string,
    private maxBytes: number,
  ) {}

  async list() {
    const out: MediaItem[] = [];
    for await (const page of paginateListObjectsV2({ client: this.s3 }, { Bucket: this.bucket, Prefix: "media/" })) {
      for (const o of page.Contents ?? []) {
        out.push({ key: o.Key!, url: `/${o.Key}`, size: o.Size ?? 0, uploadedAt: o.LastModified!.toISOString() });
      }
    }
    return out.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  async startUpload(filename: string) {
    const { key, type } = mediaTarget(filename);
    const fields = { "Content-Type": type, "Cache-Control": MEDIA_CACHE };
    const post = await createPresignedPost(this.s3, {
      Bucket: this.bucket,
      Key: key,
      Fields: fields,
      Conditions: [["content-length-range", 1, this.maxBytes], ...Object.entries(fields).map(([k, v]) => ({ [k]: v }))],
      Expires: 300,
    });
    return { post, url: `/${key}` };
  }

  async delete(key: string) {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
