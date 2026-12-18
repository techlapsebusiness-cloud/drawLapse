/** AES-GCM over a gzip of the scene. The key never leaves the URL fragment. */

export function bytesToBase64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64urlToBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  try {
    const bin = atob(value.replace(/-/g, "+").replace(/_/g, "/") + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function owned(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([owned(bytes)]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([owned(bytes)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export type Sealed = { body: Uint8Array; key: Uint8Array };

/** `body` is the 12-byte IV followed by ciphertext. `key` is the raw AES-256 key. */
export async function sealScene(json: string): Promise<Sealed> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const gz = await gzip(owned(new TextEncoder().encode(json)));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, owned(gz)));
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  const body = new Uint8Array(iv.length + ct.length);
  body.set(iv, 0);
  body.set(ct, iv.length);
  return { body, key: raw };
}

export async function openScene(body: Uint8Array, keyBytes: Uint8Array): Promise<string> {
  if (body.length < 13 || keyBytes.length !== 32) throw new Error("incomplete");
  const iv = body.slice(0, 12);
  const ct = body.slice(12);
  const key = await crypto.subtle.importKey("raw", owned(keyBytes), { name: "AES-GCM" }, false, ["decrypt"]);
  const gz = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: owned(iv) }, key, owned(ct)));
  return new TextDecoder().decode(await gunzip(gz));
}

export function shareUrl(origin: string, id: string, key: Uint8Array): string {
  return `${origin}/s/${id}#k=${bytesToBase64url(key)}`;
}

/** The fragment key. Null when the link was pasted without `#k=`. */
export function keyFromHash(hash: string): Uint8Array | null {
  const match = hash.match(/(?:^#|[?&])k=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) return null;
  const bytes = base64urlToBytes(match[1]);
  return bytes && bytes.length === 32 ? bytes : null;
}

export function shareRequest(origin: string, id: string, body: Uint8Array): { url: string; body: Uint8Array } {
  return { url: `${origin}/shares/${id}`, body };
}
