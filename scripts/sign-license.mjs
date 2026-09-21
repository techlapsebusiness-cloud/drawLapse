/**
 * Sign a Pro licence key offline.
 * Usage: LICENSE_PRIVATE_KEY=<pkcs8-base64> node scripts/sign-license.mjs [expMs]
 * expMs = 0 means no expiry.
 * The matching public key is embedded in src/license.ts.
 */
import { createPrivateKey, sign } from "node:crypto";

const b64 = process.env.LICENSE_PRIVATE_KEY;
if (!b64) {
  console.error("Set LICENSE_PRIVATE_KEY to a PKCS8 ECDSA P-256 key (base64).");
  process.exit(1);
}

const exp = Number(process.argv[2] ?? 0);
const payload = JSON.stringify({ v: 1, tier: "pro", exp });
const key = createPrivateKey({
  key: Buffer.from(b64, "base64"),
  format: "der",
  type: "pkcs8",
});
const signature = sign("sha256", Buffer.from(payload), { key, dsaEncoding: "ieee-p1363" });
const body = Buffer.from(payload).toString("base64url");
const sig = signature.toString("base64url");
console.log(`ic1.${body}.${sig}`);
