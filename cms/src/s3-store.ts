import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectVersionsCommand,
  paginateListObjectsV2,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { type Entry, PreconditionFailed, type PutOptions, type Store } from "./store.ts";

const unquote = (etag = "") => etag.replaceAll('"', "");
const status = (e: unknown) => (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;

export class S3Store implements Store {
  constructor(
    private s3: S3Client,
    readonly bucket: string,
  ) {}

  private async read(key: string, versionId?: string) {
    try {
      const r = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key, VersionId: versionId }));
      return { body: await r.Body!.transformToString("utf-8"), etag: unquote(r.ETag) };
    } catch (e) {
      if (status(e) === 404) return undefined;
      throw e;
    }
  }

  get(key: string) {
    return this.read(key);
  }

  async put(key: string, body: string, opts: PutOptions = {}) {
    try {
      const r = await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: opts.contentType,
          CacheControl: opts.cacheControl,
          IfMatch: opts.ifMatch && `"${opts.ifMatch}"`,
          IfNoneMatch: opts.ifAbsent ? "*" : undefined,
        }),
      );
      return unquote(r.ETag);
    } catch (e) {
      throw this.conflict(e, key, opts.ifMatch !== undefined || opts.ifAbsent === true);
    }
  }

  async delete(key: string, opts: { ifMatch?: string } = {}) {
    try {
      await this.s3.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key, IfMatch: opts.ifMatch && `"${opts.ifMatch}"` }),
      );
    } catch (e) {
      throw this.conflict(e, key, opts.ifMatch !== undefined);
    }
  }

  /** 412: condition false. 409: lost a race with a concurrent write. 404: If-Match on a deleted key. */
  private conflict(e: unknown, key: string, conditional: boolean) {
    return conditional && [404, 409, 412].includes(status(e) ?? 0) ? new PreconditionFailed(key) : e;
  }

  async list(prefix: string) {
    const out: Entry[] = [];
    for await (const page of paginateListObjectsV2({ client: this.s3 }, { Bucket: this.bucket, Prefix: prefix })) {
      for (const o of page.Contents ?? []) {
        out.push({
          key: o.Key!,
          etag: unquote(o.ETag),
          size: o.Size ?? 0,
          lastModified: o.LastModified!.toISOString(),
        });
      }
    }
    return out;
  }

  async versions(key: string, limit: number) {
    const r = await this.s3.send(
      new ListObjectVersionsCommand({ Bucket: this.bucket, Prefix: key, MaxKeys: limit }),
    );
    return (r.Versions ?? [])
      .filter((v) => v.Key === key)
      .map((v) => ({ versionId: v.VersionId!, lastModified: v.LastModified!.toISOString() }));
  }

  async getVersion(key: string, versionId: string) {
    try {
      return (await this.read(key, versionId))?.body;
    } catch (e) {
      if (status(e) === 400) return undefined; // not a well-formed version id
      throw e;
    }
  }
}
