import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { geofencingWorkspaces } from "@/lib/db/operations-schema";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import project from "../../../neon.project.json";
import { calendarDay, FenceError, transition, type FenceState, type fenceRequest } from "./geofencing";
import type { Boundary } from "./workflow";
import type { z } from "zod";

const directory = resolve(process.cwd(), "..", ".dev-runtime");
const path = resolve(directory, "geofencing-v1.json");
const queue = globalThis as typeof globalThis & { fruitelligenceFenceQueue?: Promise<unknown> };

export function isGeofencingPreview(host: string | null) {
  return process.env.NODE_ENV === "development" && process.env.OPERATIONS_PREVIEW === "1" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "");
}

function rectangle(w: number, s: number, e: number, n: number): Boundary {
  return { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
}

function example(): FenceState {
  const farmId = "88125ffb-8689-4b21-ac20-8529d205d9b8";
  const blockId = "4462eb43-3402-4619-8694-01e36bb5f19a";
  return {
    revision: 0,
    zones: [
      { id: farmId, name: "Ajwa Farm", kind: "farm", boundary: rectangle(67.107, 25.101, 67.119, 25.117) },
      { id: blockId, farmId, name: "East Orchard", kind: "block", boundary: rectangle(67.11, 25.104, 67.115, 25.11) },
      { id: "a6c5e685-afc0-46e1-8c45-b537a98dd361", name: "Orchard Packing House", kind: "warehouse",
        boundary: rectangle(67.121, 25.111, 67.123, 25.113) },
    ],
    plantings: [{ id: "5533ffb0-7d34-4fd4-b022-f88f77a08c0e", blockId, fruit: "Date", variety: "Ajwa", trees: 120 }],
    crops: [{ id: "7671801c-f95b-49f1-b66d-780ea7c97d64", blockId, fruit: "Date", variety: "Ajwa",
      grower: "Amina", due: calendarDay(), treatments: ["eu-548"], submittedAt: new Date().toISOString(), stage: "pending" }],
  };
}

async function readLocalFence(): Promise<FenceState> {
  try { return JSON.parse(await readFile(path, "utf8")) as FenceState; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return example();
  }
}

async function commit(request: z.infer<typeof fenceRequest>) {
  const current = await readLocalFence();
  if (current.revision !== request.revision) throw new FenceError("revisionConflict");
  const updated = transition(current, request.actor, request.action, new Date(), randomUUID);
  await mkdir(directory, { recursive: true });
  const temporary = resolve(directory, "geofencing-" + randomUUID() + ".tmp");
  try {
    await writeFile(temporary, JSON.stringify(updated), { flag: "wx" });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
  return updated;
}

function useNeon() {
  const storage = process.env.GEOFENCING_PREVIEW_STORAGE;
  if (storage === "neon") {
    const url = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL);
    const developmentHost = project.development.host.replace(/^([^.]+)\./, "$1-pooler.");
    if (process.env.APP_DATABASE_ENV !== "development" || !url || url.hostname !== developmentHost ||
      decodeURIComponent(url.pathname.slice(1)) !== project.database) {
      throw new Error("Shared geofencing preview requires the configured Neon development database.");
    }
    return true;
  }
  if (!storage || storage === "file") return false;
  throw new Error("Invalid geofencing preview storage setting.");
}

const workspaceId = "preview";

async function readSharedFence() {
  const db = getDb();
  const lookup = () => db.select({ snapshot: geofencingWorkspaces.snapshot }).from(geofencingWorkspaces)
    .where(eq(geofencingWorkspaces.id, workspaceId));
  const [existing] = await lookup();
  if (existing) return existing.snapshot;
  const snapshot = await readLocalFence();
  await db.insert(geofencingWorkspaces).values({ id: workspaceId, revision: snapshot.revision, snapshot })
    .onConflictDoNothing({ target: geofencingWorkspaces.id });
  const [initialized] = await lookup();
  if (!initialized) throw new Error("Could not initialize the geofencing preview workspace.");
  return initialized.snapshot;
}

export async function readFence() {
  return useNeon() ? readSharedFence() : readLocalFence();
}

async function commitShared(request: z.infer<typeof fenceRequest>) {
  await readSharedFence();
  return getDb().transaction(async tx => {
    const [current] = await tx.select().from(geofencingWorkspaces)
      .where(eq(geofencingWorkspaces.id, workspaceId)).for("update");
    if (!current || current.revision !== request.revision) throw new FenceError("revisionConflict");
    const updated = transition(current.snapshot, request.actor, request.action, new Date(), randomUUID);
    await tx.update(geofencingWorkspaces).set({ revision: updated.revision, snapshot: updated })
      .where(eq(geofencingWorkspaces.id, workspaceId));
    return updated;
  });
}

export function writeFence(request: z.infer<typeof fenceRequest>) {
  if (useNeon()) return commitShared(request);
  const result = (queue.fruitelligenceFenceQueue ?? Promise.resolve()).then(() => commit(request));
  queue.fruitelligenceFenceQueue = result.catch(() => undefined);
  return result;
}
