import { createHash } from "node:crypto";
import convertHeic from "heic-convert";
import sharp from "sharp";

export const PROOF_MAX_BYTES = 8 * 1024 * 1024;
export type ProofType = "jpg" | "png" | "heic" | "pdf";

/** Guards against decompression bombs: far above any phone screenshot or photo. */
const MAX_PIXELS = 60_000_000;
const HASH_SIZE = 32;

/** File type from its first bytes; the extension and MIME type are never trusted. */
export function sniffProof(bytes: Uint8Array): ProofType | null {
  const text = Buffer.from(bytes.subarray(0, 16)).toString("latin1");
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (text.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (text.startsWith("%PDF-")) return "pdf";
  if (text.slice(4, 8) === "ftyp" && /^(heic|heix|heim|heis|mif1|msf1)$/.test(text.slice(8, 12))) return "heic";
  return null;
}

/** HEIC → JPG, because browsers (and the admin's phone) can't show HEIC. */
export async function heicToJpg(bytes: Uint8Array): Promise<Buffer> {
  return Buffer.from(await convertHeic({ buffer: bytes, format: "JPEG", quality: 0.9 }));
}

/** Upright JPEG without metadata (no GPS or device data) for the vision model. */
export async function forVision(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 88 })
    .toBuffer();
}

/**
 * Fingerprint for spotting a reused screenshot. Images: a 32×32 greyscale
 * thumbnail, which survives re-compression and resizing but still shows a
 * different name or transaction number (receipts from one app look alike, so
 * a 64-bit hash would match different payments). PDFs: exact SHA-256.
 */
export async function perceptualHash(bytes: Uint8Array, type: ProofType): Promise<string> {
  if (type === "pdf") return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  const thumbnail = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .flatten({ background: "#ffffff" })
    .greyscale()
    .resize(HASH_SIZE, HASH_SIZE, { fit: "fill" })
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  return `thumb:${thumbnail.toString("hex")}`;
}

/** Measured on receipts: re-saved copies differ by at most 17 anywhere, other payments by 25 or more. */
const MAX_DIFFERENCE = 20;

/** True when two fingerprints are the same picture (or the same PDF). */
export function sameImage(a: string, b: string): boolean {
  if (!a.startsWith("thumb:") || !b.startsWith("thumb:")) return a === b;
  const x = Buffer.from(a.slice(6), "hex");
  const y = Buffer.from(b.slice(6), "hex");
  return x.length === y.length && x.every((value, i) => Math.abs(value - y[i]) <= MAX_DIFFERENCE);
}
