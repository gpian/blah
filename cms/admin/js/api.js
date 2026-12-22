import { forget, idToken } from "./auth.js";

/** Set by app.js; called when the session has ended. */
export const hooks = { signedOut() {} };

async function request(method, path, body) {
  const token = await idToken();
  if (!token) {
    hooks.signedOut();
    throw new Error("Your session has ended. Please sign in again.");
  }
  const res = await fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 401) {
    forget();
    hooks.signedOut();
    throw new Error("Your session has ended. Please sign in again.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? `The server answered ${res.status}. Please try again.`), { status: res.status });
  return json;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body) => request("POST", path, body),
  put: (path, body) => request("PUT", path, body),
  del: (path) => request("DELETE", path),
};

/** Uploads straight to storage with a signed form and returns the file's site path. */
export async function upload(file) {
  const { post, url } = await api.post("/media", { filename: file.name });
  const form = new FormData();
  for (const [k, v] of Object.entries(post.fields)) form.append(k, v);
  form.append("file", file); // must come last
  const res = await fetch(post.url, { method: "POST", body: form });
  if (!res.ok) {
    const tooLarge = (await res.text()).includes("EntityTooLarge");
    throw new Error(tooLarge ? `${file.name} is larger than this site allows.` : `${file.name} could not be uploaded.`);
  }
  return url;
}
