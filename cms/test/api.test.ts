import { beforeAll, describe, expect, it } from "vitest";
import { mediaTarget } from "../src/media.ts";
import { setup } from "./helpers.ts";

describe("api", () => {
  it("covers a page's life over HTTP", async () => {
    const { call, live } = await setup();
    const made = await call("editor", "POST /api/pages", { type: "page", title: "T", path: "/t/", body: "hello" });
    expect(made).toMatchObject({ status: 200, body: { status: "draft", path: "t", updatedBy: "me@example.com" } });
    const url = `/api/pages/${made.body.id}`;
    expect(await call("editor", `PUT ${url}`, { ...made.body, body: "bye" })).toMatchObject({ status: 200, body: { version: 2 } });
    expect(await call("editor", `POST ${url}/publish`)).toMatchObject({ body: { status: "published" } });
    expect(await live("t/index.html")).toContain("bye");
    expect(await call("editor", `DELETE ${url}`)).toMatchObject({ status: 200 });
    expect((await call("editor", `GET ${url}`)).status).toBe(404);
  });

  it("limits editors to content and refuses users without a role", async () => {
    const { call } = await setup();
    for (const r of ["PUT /api/settings", "POST /api/themes", "GET /api/users", "POST /api/users", "DELETE /api/users/x", "POST /api/rebuild"]) {
      expect((await call("editor", r)).status, r).toBe(403);
    }
    expect((await call(undefined, "GET /api/pages")).status).toBe(403);
  });

  it("explains invalid input", async () => {
    const { call } = await setup();
    const r = await call("admin", "POST /api/pages", { type: "page", title: "", path: "Bad Path" });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain("path");
    expect((await call("admin", "GET /api/nope")).status).toBe(404);
  });

  it("does not let admins lock themselves out", async () => {
    const { call, calls } = await setup();
    expect((await call("admin", "DELETE /api/users/me")).status).toBe(400);
    expect((await call("admin", "PUT /api/users/me", { role: "editor" })).status).toBe(400);
    expect((await call("admin", "DELETE /api/users/other")).status).toBe(200);
    expect(calls.removedUsers).toEqual(["other"]);
  });

  it("protects media that is in use and keys outside media/", async () => {
    const { call, calls } = await setup();
    const key = "media/2026/01/ab12-x.png";
    await call("editor", "POST /api/pages", { type: "page", title: "Uses it", path: "u", body: `![](/${key})` });
    expect((await call("editor", `DELETE /api/media?key=${key}`)).body.error).toContain('"Uses it"');
    expect((await call("editor", `DELETE /api/media?key=${key}&force=1`)).status).toBe(200);
    expect((await call("editor", "DELETE /api/media?key=pages/x.json")).status).toBe(400);
    expect(calls.deletedMedia).toEqual([key]);
  });
});

describe("mediaTarget", () => {
  it("derives a safe key and type from the file name", () => {
    const t = mediaTarget("../Été photo.JPG", new Date("2026-03-01"));
    expect(t.key).toMatch(/^media\/2026\/03\/[0-9a-f]{8}-ete-photo\.jpg$/);
    expect(t.type).toBe("image/jpeg");
    for (const bad of ["x.html", "x", ".png", "x.constructor"]) expect(() => mediaTarget(bad)).toThrow("not allowed");
  });
});

describe("lambda", () => {
  let roleOf: typeof import("../src/lambda.ts").roleOf;
  beforeAll(async () => {
    const { mkdtempSync, mkdirSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const root = mkdtempSync(join(tmpdir(), "cms-"));
    mkdirSync(join(root, "themes"));
    Object.assign(process.env, {
      LAMBDA_TASK_ROOT: root, SITE_URL: "x", CONTENT_BUCKET: "x", SITE_BUCKET: "x", MEDIA_BUCKET: "x",
      MAX_UPLOAD_MB: "1", USER_POOL_ID: "x", SITE_DISTRIBUTION_ID: "x", AWS_REGION: "us-east-1",
    });
    ({ roleOf } = await import("../src/lambda.ts"));
  });
  it("reads the role from API Gateway's flattened group claim", () => {
    expect(roleOf("[editor admin]")).toBe("admin");
    expect(roleOf("[editor]")).toBe("editor");
    expect(roleOf("[administrators]")).toBeUndefined();
    expect(roleOf(undefined)).toBeUndefined();
  });
});
