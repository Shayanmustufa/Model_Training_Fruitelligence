export const CHUNK_BYTES = 1_048_576;
export const MAX_DATASET_BYTES = 200 * 1024 * 1024;
export type WorkbenchImage = {
  id: string;
  name: string;
  type: string;
  size: number;
  width: number;
  height: number;
  sha256: string;
};
export type WorkbenchManifest = {
  version: 1;
  draftId: string;
  revision: number;
  varieties: { id: string; name: string; images: WorkbenchImage[] }[];
};
export type WorkbenchStatus =
  "uploading" | "queued" | "downloading" | "failed" | "received" | "cancelled" | "expired";
export type WorkbenchTrainingStatus = "not_started" | "in_progress" | "completed" | "failed";
export type WorkbenchJob = {
  id: string;
  draftId: string;
  revision: number;
  status: WorkbenchStatus;
  trainingStatus: WorkbenchTrainingStatus;
  trainingUpdatedAt: string | null;
  expectedBytes: number;
  uploadedBytes: number;
  imageCount: number;
  createdAt: string;
  expiresAt: string;
  receivedAt: string | null;
  estimatedReadyAt: string | null;
  payloadPurgedAt: string | null;
  manifestSha256: string;
};
export class WorkbenchServiceError extends Error {
  constructor(
    public code: string,
    public status: number = 400,
  ) {
    super(code);
    this.name = "WorkbenchServiceError";
  }
}
export function parseManifest(value: unknown): WorkbenchManifest {
  const bad = () => {
    throw new WorkbenchServiceError("INVALID_MANIFEST");
  };
  const record = (v: unknown): Record<string, unknown> =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : bad();
  const id = (v: unknown) =>
    typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      v,
    )
      ? v.toLowerCase()
      : bad();
  const num = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max
      ? v
      : bad();
  const str = (v: unknown, max: number) =>
    typeof v === "string" &&
    v.trim().length > 0 &&
    v.length <= max &&
    !/[\u0000-\u001f\u007f]/u.test(v)
      ? v
      : bad();
  const m = record(value);
  if (
    m.version !== 1 ||
    !Array.isArray(m.varieties) ||
    m.varieties.length < 1 ||
    m.varieties.length > 50
  )
    bad();
  let count = 0,
    bytes = 0;
  const draftId = id(m.draftId);
  const ids = new Set<string>([draftId]),
    hashes = new Set<string>(),
    labels = new Set<string>();
  const unique = (set: Set<string>, v: string) => {
    if (set.has(v)) bad();
    set.add(v);
    return v;
  };
  const varieties = (m.varieties as unknown[]).map((v) => {
    const c = record(v);
    const name = str(c.name, 80).normalize("NFKC").trim().replace(/\s+/gu, " ");
    if (name.length > 80) bad();
    unique(labels, name.toLocaleLowerCase("en"));
    if (!Array.isArray(c.images) || !c.images.length) bad();
    return {
      id: unique(ids, id(c.id)),
      name,
      images: (c.images as unknown[]).map((v) => {
        const i = record(v);
        const image = {
          id: unique(ids, id(i.id)),
          name: str(i.name, 255),
          type: str(i.type, 20),
          size: num(i.size, 1, 10 * 1024 * 1024),
          width: num(i.width, 64, 8192),
          height: num(i.height, 64, 8192),
          sha256: str(i.sha256, 64),
        };
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(image.type) ||
          image.width * image.height > 25_000_000 ||
          !/^[a-f0-9]{64}$/.test(image.sha256)
        )
          bad();
        unique(hashes, image.sha256);
        bytes += image.size;
        count++;
        if (bytes > MAX_DATASET_BYTES || count > 500) bad();
        return image;
      }),
    };
  });
  return {
    version: 1,
    draftId,
    revision: num(m.revision, 0, Number.MAX_SAFE_INTEGER),
    varieties,
  };
}
