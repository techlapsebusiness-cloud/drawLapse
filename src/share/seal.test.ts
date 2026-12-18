import assert from "node:assert/strict";
import test from "node:test";
import { keyFromHash, openScene, sealScene, shareRequest, shareUrl } from "./seal.ts";

test("a sealed scene opens with the key and fails without it", async () => {
  const json = '{"version":1,"name":"Canvas 18 Dec"}';
  const sealed = await sealScene(json);
  assert.equal(await openScene(sealed.body, sealed.key), json);
  const wrong = new Uint8Array(sealed.key);
  wrong[0] = wrong[0]! ^ 0xff;
  await assert.rejects(() => openScene(sealed.body, wrong));
  await assert.rejects(() => openScene(sealed.body.slice(0, 8), sealed.key));
});

test("the key lives in the fragment and is absent from the upload", async () => {
  const sealed = await sealScene("[]");
  const url = shareUrl("https://drawlapse.app", "abc", sealed.key);
  const hash = url.slice(url.indexOf("#"));
  assert.equal(keyFromHash(hash)?.length, 32);
  assert.equal(keyFromHash(""), null);
  assert.equal(keyFromHash("#k=short"), null);
  const req = shareRequest("https://drawlapse.app", "abc", sealed.body);
  assert.equal(req.url.includes("#"), false);
  assert.equal(req.url.includes("k="), false);
  assert.equal(new TextDecoder().decode(req.body).includes("Canvas"), false);
  assert.equal(req.body[0] === sealed.body[0], true);
});
