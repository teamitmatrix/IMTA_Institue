/** True when the email's domain ends in a university suffix (e.g. ".edu.pk"). */
export function isUniversityEmail(email: string, suffixes: readonly string[]): boolean {
  const domain = email.trim().toLowerCase().split("@").at(-1);
  return email.includes("@") && suffixes.some((suffix) => domain?.endsWith(suffix));
}

/** Where a student ID waits between upload and submission. Server-generated, never user-chosen. */
export const STUDENT_ID_PATH = /^pending\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(jpg|png|pdf)$/;

/** File type from its first bytes, so a renamed file can't pass as an image. */
export function sniffFileType(bytes: Uint8Array): "jpg" | "png" | "pdf" | null {
  const starts = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  if (starts(0xff, 0xd8, 0xff)) return "jpg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf";
  return null;
}
