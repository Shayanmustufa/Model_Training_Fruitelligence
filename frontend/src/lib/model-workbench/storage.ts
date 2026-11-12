/** Browser-only originals and backups for the administrator's current workbench draft. */
export const LIMITS = Object.freeze({
  maxVarieties: 50,
  maxImages: 500,
  maxImageBytes: 10 * 1024 * 1024,
  maxDatasetBytes: 200 * 1024 * 1024,
  minDimension: 64,
  maxDimension: 8192,
  maxPixels: 25_000_000,
  nameLength: 80,
});

export type WorkbenchErrorCode =
  | "storageUnavailable" | "storageQuota" | "storageFailed" | "draftConflict"
  | "draftCorrupt" | "invalidName" | "duplicateName" | "tooManyVarieties"
  | "unsupportedImage" | "invalidImage" | "imageTooLarge" | "invalidDimensions"
  | "duplicateImage" | "conflictingImage" | "datasetTooLarge" | "tooManyImages"
  | "invalidArchive";

export class WorkbenchError extends Error {
  constructor(public readonly code: WorkbenchErrorCode, options?: ErrorOptions) {
    super(code, options);
    this.name = "WorkbenchError";
  }
}

export interface DraftImage {
  id: string;
  name: string;
  blob: Blob;
  size: number;
  type: string;
  width: number;
  height: number;
  sha256: string;
  createdAt: string;
}
export interface Variety { id: string; name: string; images: DraftImage[] }
export interface WorkbenchDraft {
  schemaVersion: 1;
  id: string;
  ownerId: string;
  revision: number;
  updatedAt: string;
  varieties: Variety[];
}

const DATABASE = "agrovisoon-model-workbench";
const STORE = "drafts";
const MAGIC = new TextEncoder().encode("AGROVIS-WB-1\n");
const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;
const ID = /^[a-zA-Z0-9_-]{1,128}$/;
const HASH = /^[a-f0-9]{64}$/;
const MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export function normalizeName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function validateName(name: string, varieties: Variety[], excludeId?: string): string {
  const cleaned = name.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (!cleaned || cleaned.length > LIMITS.nameLength || /[\u0000-\u001f\u007f]/u.test(cleaned)) {
    throw new WorkbenchError("invalidName");
  }
  if (varieties.some(v => v.id !== excludeId && normalizeName(v.name) === normalizeName(cleaned))) {
    throw new WorkbenchError("duplicateName");
  }
  return cleaned;
}

export function newDraft(ownerId: string): WorkbenchDraft {
  if (!ownerId || ownerId.length > 256) throw new WorkbenchError("draftCorrupt");
  return { schemaVersion: 1, id: crypto.randomUUID(), ownerId, revision: 0,
    updatedAt: new Date().toISOString(), varieties: [] };
}

function storageError(error: unknown): WorkbenchError {
  if (error instanceof WorkbenchError) return error;
  const name = error instanceof DOMException ? error.name : "";
  return new WorkbenchError(name === "QuotaExceededError" ? "storageQuota"
    : name === "SecurityError" || name === "NotSupportedError" ? "storageUnavailable"
    : "storageFailed", { cause: error });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new WorkbenchError("storageUnavailable")); return; }
    let request: IDBOpenDBRequest;
    try { request = indexedDB.open(DATABASE, 1); }
    catch (error) { reject(storageError(error)); return; }
    let abandoned = false;
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "ownerId" });
      }
    };
    request.onblocked = () => { abandoned = true; reject(new WorkbenchError("storageUnavailable")); };
    request.onerror = () => reject(storageError(request.error));
    request.onsuccess = () => {
      if (abandoned) { request.result.close(); return; }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function timestamp(value: unknown): value is string {
  return typeof value === "string" && value.length < 40 && Number.isFinite(Date.parse(value));
}
function identifier(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}
function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

/** Validate every record before accepting persisted structured-clone data. */
function assertDraft(value: unknown, ownerId: string): asserts value is WorkbenchDraft {
  if (!record(value) || value.schemaVersion !== 1 || !identifier(value.id)
    || value.ownerId !== ownerId || !integer(value.revision) || value.revision < 0
    || !timestamp(value.updatedAt) || !Array.isArray(value.varieties)) {
    throw new WorkbenchError("draftCorrupt");
  }
  if (value.varieties.length > LIMITS.maxVarieties) throw new WorkbenchError("tooManyVarieties");
  const ids = new Set<string>([value.id]);
  const hashes = new Set<string>();
  const names = new Set<string>();
  let total = 0;
  let count = 0;
  for (const variety of value.varieties) {
    if (!record(variety) || !identifier(variety.id) || ids.has(variety.id)
      || typeof variety.name !== "string" || !Array.isArray(variety.images)) {
      throw new WorkbenchError("draftCorrupt");
    }
    ids.add(variety.id);
    validateName(variety.name, []);
    const normalized = normalizeName(variety.name);
    if (names.has(normalized)) throw new WorkbenchError("duplicateName");
    names.add(normalized);
    for (const img of variety.images) {
      if (!record(img) || !identifier(img.id) || ids.has(img.id)
        || typeof img.name !== "string" || img.name.length < 1 || img.name.length > 255
        || !(img.blob instanceof Blob) || !integer(img.size) || img.size <= 0
        || img.size !== img.blob.size || img.size > LIMITS.maxImageBytes
        || typeof img.type !== "string" || !MIME.has(img.type)
        || img.blob.type !== img.type || !integer(img.width) || !integer(img.height)
        || img.width < LIMITS.minDimension || img.height < LIMITS.minDimension
        || img.width > LIMITS.maxDimension || img.height > LIMITS.maxDimension
        || img.width * img.height > LIMITS.maxPixels
        || typeof img.sha256 !== "string" || !HASH.test(img.sha256) || !timestamp(img.createdAt)) {
        throw new WorkbenchError("draftCorrupt");
      }
      ids.add(img.id);
      if (hashes.has(img.sha256)) throw new WorkbenchError("duplicateImage");
      hashes.add(img.sha256);
      total += img.size;
      count++;
    }
  }
  if (total > LIMITS.maxDatasetBytes) throw new WorkbenchError("datasetTooLarge");
  if (count > LIMITS.maxImages) throw new WorkbenchError("tooManyImages");
}

export async function loadDraft(ownerId: string): Promise<WorkbenchDraft | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, "readonly");
      const request = transaction.objectStore(STORE).get(ownerId);
      let result: WorkbenchDraft | null = null;
      let failure: unknown;
      request.onsuccess = () => {
        try {
          if (request.result !== undefined) { assertDraft(request.result, ownerId); result = request.result; }
        } catch (error) { failure = new WorkbenchError("draftCorrupt", { cause: error }); }
      };
      transaction.oncomplete = () => failure ? reject(failure) : resolve(result);
      transaction.onabort = () => reject(storageError(transaction.error));
      transaction.onerror = () => { /* onabort supplies the transaction error. */ };
    });
  } catch (error) { throw storageError(error); }
  finally { database.close(); }
}

/** Comparison and write share one readwrite transaction, including across tabs. */
export async function saveDraft(draft: WorkbenchDraft, expectedRevision: number | null): Promise<WorkbenchDraft> {
  assertDraft(draft, draft.ownerId);
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      const request = store.get(draft.ownerId);
      let failure: unknown;
      let saved: WorkbenchDraft;
      request.onsuccess = () => {
        try {
          const existing: unknown = request.result;
          if (existing !== undefined) assertDraft(existing, draft.ownerId);
          if ((existing === undefined && expectedRevision !== null)
            || (existing !== undefined && (expectedRevision === null || existing.revision !== expectedRevision))) {
            throw new WorkbenchError("draftConflict");
          }
          saved = { ...draft, revision: (expectedRevision ?? 0) + 1, updatedAt: new Date().toISOString() };
          store.put(saved);
        } catch (error) { failure = error; transaction.abort(); }
      };
      transaction.oncomplete = () => resolve(saved);
      transaction.onabort = () => reject(failure ?? storageError(transaction.error));
      transaction.onerror = () => { /* onabort handles errors without cancelling default abort. */ };
    });
  } catch (error) { throw storageError(error); }
  finally { database.close(); }
}

function detectMime(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)) return "image/png";
  if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

async function dimensions(blob: Blob): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob);
    try { return { width: bitmap.width, height: bitmap.height }; }
    finally { bitmap.close(); }
  }
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    const cleanup = () => { URL.revokeObjectURL(url); image.onload = null; image.onerror = null; };
    image.onload = () => { const result = { width: image.naturalWidth, height: image.naturalHeight }; cleanup(); resolve(result); };
    image.onerror = () => { cleanup(); reject(new WorkbenchError("invalidImage")); };
    image.src = url;
  });
}

export async function validateImage(file: Blob & { name?: string }): Promise<DraftImage> {
  if (!file.size || file.size > LIMITS.maxImageBytes) throw new WorkbenchError("imageTooLarge");
  const type = detectMime(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!type || (file.type && file.type !== type)) throw new WorkbenchError("unsupportedImage");
  const blob = file.slice(0, file.size, type);
  let size: { width: number; height: number };
  try { size = await dimensions(blob); }
  catch (error) { throw new WorkbenchError("invalidImage", { cause: error }); }
  if (size.width < LIMITS.minDimension || size.height < LIMITS.minDimension
    || size.width > LIMITS.maxDimension || size.height > LIMITS.maxDimension
    || size.width * size.height > LIMITS.maxPixels) throw new WorkbenchError("invalidDimensions");
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return { id: crypto.randomUUID(), name: (file.name || "image").slice(0, 255), blob,
    size: blob.size, type, ...size, sha256: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join(""),
    createdAt: new Date().toISOString() };
}

export function assertImageAddition(draft: WorkbenchDraft, varietyId: string, image: DraftImage): void {
  if (!draft.varieties.some(v => v.id === varietyId)) throw new WorkbenchError("draftCorrupt");
  let count = 0;
  let bytes = image.size;
  for (const variety of draft.varieties) {
    for (const existing of variety.images) {
      if (existing.sha256 === image.sha256) {
        throw new WorkbenchError(variety.id === varietyId ? "duplicateImage" : "conflictingImage");
      }
      count++;
      bytes += existing.size;
    }
  }
  if (count >= LIMITS.maxImages) throw new WorkbenchError("tooManyImages");
  if (bytes > LIMITS.maxDatasetBytes) throw new WorkbenchError("datasetTooLarge");
}

/** Uncompressed, versioned container: magic, big-endian JSON length, manifest, original bytes. */
export function exportDraft(draft: WorkbenchDraft): Blob {
  assertDraft(draft, draft.ownerId);
  let offset = 0;
  const images: Blob[] = [];
  const manifest = { schemaVersion: 1, id: draft.id, updatedAt: draft.updatedAt,
    varieties: draft.varieties.map(v => ({ id: v.id, name: v.name, images: v.images.map(img => {
      const { blob, ...metadata } = img;
      images.push(blob);
      const item = { ...metadata, offset };
      offset += blob.size;
      return item;
    }) })) };
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  if (json.byteLength > MAX_MANIFEST_BYTES) throw new WorkbenchError("invalidArchive");
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, json.byteLength, false);
  return new Blob([MAGIC, length, json, ...images], { type: "application/octet-stream" });
}

export async function importDraft(file: Blob, ownerId: string): Promise<WorkbenchDraft> {
  try {
    const prefixSize = MAGIC.byteLength + 4;
    if (file.size < prefixSize || file.size > LIMITS.maxDatasetBytes + MAX_MANIFEST_BYTES + prefixSize) {
      throw new WorkbenchError("invalidArchive");
    }
    const prefix = new Uint8Array(await file.slice(0, prefixSize).arrayBuffer());
    if (!MAGIC.every((b, i) => prefix[i] === b)) throw new WorkbenchError("invalidArchive");
    const length = new DataView(prefix.buffer).getUint32(MAGIC.byteLength, false);
    if (!length || length > MAX_MANIFEST_BYTES || prefixSize + length > file.size) throw new WorkbenchError("invalidArchive");
    const manifest: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await file.slice(prefixSize, prefixSize + length).arrayBuffer()));
    if (!record(manifest) || manifest.schemaVersion !== 1 || !identifier(manifest.id)
      || !timestamp(manifest.updatedAt) || !Array.isArray(manifest.varieties)
      || manifest.varieties.length > LIMITS.maxVarieties) throw new WorkbenchError("invalidArchive");
    const draft = newDraft(ownerId);
    let offset = 0;
    let count = 0;
    const allIds = new Set<string>([manifest.id]);
    for (const variety of manifest.varieties) {
      if (!record(variety) || !identifier(variety.id) || allIds.has(variety.id)
        || typeof variety.name !== "string" || !Array.isArray(variety.images)) throw new WorkbenchError("invalidArchive");
      allIds.add(variety.id);
      const output: Variety = { id: variety.id, name: validateName(variety.name, draft.varieties), images: [] };
      draft.varieties.push(output);
      for (const metadata of variety.images) {
        if (++count > LIMITS.maxImages) throw new WorkbenchError("tooManyImages");
        if (!record(metadata) || !identifier(metadata.id) || allIds.has(metadata.id)
          || metadata.offset !== offset || !integer(metadata.size) || metadata.size <= 0
          || metadata.size > LIMITS.maxImageBytes || typeof metadata.name !== "string"
          || !metadata.name.length || metadata.name.length > 255 || !timestamp(metadata.createdAt)
          || typeof metadata.sha256 !== "string" || !HASH.test(metadata.sha256)
          || typeof metadata.type !== "string" || !MIME.has(metadata.type)
          || !integer(metadata.width) || !integer(metadata.height)) throw new WorkbenchError("invalidArchive");
        allIds.add(metadata.id);
        if (offset + metadata.size > LIMITS.maxDatasetBytes
          || prefixSize + length + offset + metadata.size > file.size) throw new WorkbenchError("invalidArchive");
        const original = file.slice(prefixSize + length + offset, prefixSize + length + offset + metadata.size, metadata.type);
        const validated = await validateImage(Object.assign(original, { name: metadata.name }));
        if (validated.sha256 !== metadata.sha256 || validated.width !== metadata.width
          || validated.height !== metadata.height || validated.type !== metadata.type) throw new WorkbenchError("invalidArchive");
        assertImageAddition(draft, output.id, validated);
        output.images.push({ ...validated, id: metadata.id, createdAt: metadata.createdAt });
        offset += metadata.size;
      }
    }
    if (prefixSize + length + offset !== file.size) throw new WorkbenchError("invalidArchive");
    assertDraft(draft, ownerId);
    return draft;
  } catch (error) {
    if (error instanceof WorkbenchError) throw error;
    throw new WorkbenchError("invalidArchive", { cause: error });
  }
}

/** Explicitly confirmed recovery only. A valid or missing draft is never replaced. */
export async function resetCorruptDraft(ownerId: string): Promise<WorkbenchDraft> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      const request = store.get(ownerId);
      let failure: unknown;
      let recovered: WorkbenchDraft;
      request.onsuccess = () => {
        try {
          const current: unknown = request.result;
          if (current === undefined) throw new WorkbenchError("draftConflict");
          let corrupt = false;
          try { assertDraft(current, ownerId); }
          catch (error) {
            if (!(error instanceof WorkbenchError)) throw error;
            corrupt = true;
          }
          if (!corrupt) throw new WorkbenchError("draftConflict");
          const revision = record(current) && integer(current.revision) && current.revision >= 0
            ? current.revision : 0;
          // Refuse an overflowing counter rather than creating a record that cannot be read.
          if (revision >= Number.MAX_SAFE_INTEGER) throw new WorkbenchError("storageFailed");
          recovered = { ...newDraft(ownerId), revision: revision + 1 };
          store.put(recovered);
        } catch (error) { failure = error; transaction.abort(); }
      };
      transaction.oncomplete = () => resolve(recovered);
      transaction.onabort = () => reject(failure ?? storageError(transaction.error));
      transaction.onerror = () => { /* onabort supplies failure. */ };
    });
  } catch (error) { throw storageError(error); }
  finally { database.close(); }
}
