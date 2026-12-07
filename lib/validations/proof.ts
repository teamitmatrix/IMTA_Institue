/** Payment proof rules shared by the upload form and the server. */
export const MAX_PROOF_FILES = 3;
export const MAX_PROOF_BYTES = 8 * 1024 * 1024;

export const proofExtensions = ["jpg", "jpeg", "png", "heic", "pdf"] as const;
export type ProofExtension = (typeof proofExtensions)[number];

/** Browsers often leave the type of a HEIC file empty, so it comes from the extension. */
export const proofMimeTypes: Record<ProofExtension, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
  pdf: "application/pdf",
};

export function proofExtension(fileName: string): ProofExtension | null {
  const extension = fileName.split(".").at(-1)?.toLowerCase().replace("heif", "heic");
  return proofExtensions.find((known) => known === extension) ?? null;
}
