/* eslint-disable @typescript-eslint/no-require-imports -- Native Node CommonJS boundary tests. */
﻿const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const Module = require("node:module");
const { createHash, randomUUID } = require("node:crypto");
const frontend = fs.existsSync(path.resolve("src/lib/model-workbench/http.ts"))
  ? process.cwd()
  : path.resolve("frontend");
const esbuild = require(path.join(frontend, "node_modules/esbuild"));
const token = "local-connector-fixture-" + "a".repeat(40);
const jobId = randomUUID(),
  imageId = randomUUID(),
  leaseId = randomUUID();
const manifestHash = "f".repeat(64);
const savedEnv = Object.fromEntries(
  [
    "BETTER_AUTH_URL",
    "BETTER_AUTH_ADDITIONAL_ORIGINS",
    "WORKBENCH_CONNECTOR_TOKEN_HASH",
    "WORKBENCH_CONNECTOR_ID",
  ].map((key) => [key, process.env[key]]),
);
const fixture = { authError: null, calls: [], failure: null, service: {} };
globalThis.__workbenchHttpFixture = fixture;
const owner = "fixture-administrator";
let checks = 0;
const values = {
  list: { jobs: [], capacity: { reservedBytes: 0, limitBytes: 500000000 } },
  status: { job: { id: jobId }, uploaded: [] },
  create: { job: { id: jobId } },
  putChunk: { sha256: manifestHash },
  validateImage: { job: { id: jobId } },
  finalize: { job: { id: jobId } },
  cancel: { job: { id: jobId } },
  claim: { jobId, leaseId, manifestSha256: manifestHash },
  heartbeat: { leaseExpiresAt: new Date().toISOString() },
  receipt: { job: { id: jobId, status: "received" } },
  fail: { job: { id: jobId, status: "queued" } },
  getChunk: Buffer.from([0, 1, 127, 128, 255]),
};
for (const [name, value] of Object.entries(values))
  fixture.service[name] = async (...args) => {
    fixture.calls.push({ name, args });
    if (fixture.failure) throw fixture.failure;
    return value;
  };
function request(method, body, headers = {}, internal = false) {
  const all = {
    ...(internal
      ? { authorization: "Bearer " + token }
      : { origin: "http://localhost:3000" }),
    ...headers,
  };
  const opts = { method, headers: all };
  if (method !== "GET" && body !== undefined) {
    opts.body =
      typeof body === "string" ||
      body instanceof Uint8Array ||
      body instanceof ReadableStream
        ? body
        : JSON.stringify(body);
    opts.duplex = "half";
  }
  return new Request(
    "http://localhost:3000/api/" +
      (internal ? "internal" : "admin") +
      "/model-workbench/test",
    opts,
  );
}
async function main() {
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  delete process.env.BETTER_AUTH_ADDITIONAL_ORIGINS;
  process.env.WORKBENCH_CONNECTOR_TOKEN_HASH = createHash("sha256")
    .update(token)
    .digest("hex");
  process.env.WORKBENCH_CONNECTOR_ID = "fixture-server";
  const policy = path
    .join(frontend, "src/lib/auth/policy.ts")
    .replaceAll(String.fromCharCode(92), "/");
  // Export the real error constructor through the in-memory entry to
  // ensure thrown domain errors have the same identity as the bundled handler.
  const extra = await esbuild.build({
    stdin: {
      contents: `export {handleWorkbench} from ${JSON.stringify(path.join(frontend, "src/lib/model-workbench/http.ts").replaceAll(String.fromCharCode(92), "/"))};export {WorkbenchServiceError} from ${JSON.stringify(path.join(frontend, "src/lib/model-workbench/contracts.ts").replaceAll(String.fromCharCode(92), "/"))};`,
      resolveDir: frontend,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    tsconfig: path.join(frontend, "tsconfig.json"),
    packages: "external",
    plugins: [
      {
        name: "fixtures",
        setup(build) {
          build.onResolve({ filter: /^server-only$/ }, () => ({
            path: "empty",
            namespace: "mock",
          }));
          build.onResolve({ filter: /^@\/lib\/auth\/access$/ }, () => ({
            path: "access",
            namespace: "mock",
          }));
          build.onResolve({ filter: /^\.\/runtime$/ }, (args) =>
            args.importer.endsWith("http.ts")
              ? { path: "runtime", namespace: "mock" }
              : undefined,
          );
          build.onLoad({ filter: /.*/, namespace: "mock" }, (args) => ({
            contents:
              args.path === "access"
                ? `import {AccessError} from ${JSON.stringify(policy)};export async function getAdminAccess(){const f=globalThis.__workbenchHttpFixture;if(f.authError)throw new AccessError(f.authError);return {session:{user:{id:${JSON.stringify(owner)}}}};}`
                : args.path === "runtime"
                  ? "export function workbenchService(){return globalThis.__workbenchHttpFixture.service;}"
                  : "export {};",
            loader: "js",
            resolveDir: frontend,
          }));
        },
      },
    ],
  });
  const filename = path.join(frontend, "scripts", "workbench-http-memory.cjs");
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = Module._nodeModulePaths(frontend);
  compiled._compile(extra.outputFiles[0].text, filename);
  const { handleWorkbench, WorkbenchServiceError } = compiled.exports;
  async function rejected(req, segments, internal, status, code) {
    const before = fixture.calls.length;
    const response = await handleWorkbench(req, segments, internal);
    assert.equal(response.status, status);
    assert.equal((await response.json()).code, code);
    assert.equal(fixture.calls.length, before);
    assert.match(response.headers.get("cache-control"), /no-store/);
    checks++;
  }
  fixture.authError = "UNAUTHENTICATED";
  for (const [method, segments, body] of [
    ["POST", ["submissions"], {}],
    ["GET", ["submissions", jobId], undefined],
    [
      "PUT",
      ["submissions", jobId, "images", imageId, "chunks", "0"],
      Buffer.alloc(8),
    ],
  ])
    await rejected(
      request(method, body),
      segments,
      false,
      401,
      "UNAUTHENTICATED",
    );
  await rejected(
    request("POST", "x".repeat(600000)),
    ["submissions"],
    false,
    401,
    "UNAUTHENTICATED",
  );
  fixture.authError = "ADMIN_FORBIDDEN";
  await rejected(
    request("GET"),
    ["submissions"],
    false,
    403,
    "ADMIN_FORBIDDEN",
  );
  fixture.authError = null;
  await rejected(
    request("POST", {}, { origin: "https://evil.example" }),
    ["submissions"],
    false,
    403,
    "ADMIN_FORBIDDEN",
  );
  await rejected(
    request("POST", {}, { "sec-fetch-site": "cross-site" }),
    ["submissions"],
    false,
    403,
    "ADMIN_FORBIDDEN",
  );
  await rejected(
    request("GET"),
    ["submissions", "not-a-uuid"],
    false,
    400,
    "INVALID_REQUEST",
  );
  await rejected(
    request("POST", { confirm: false }),
    ["submissions", jobId, "cancel"],
    false,
    400,
    "INVALID_REQUEST",
  );
  await rejected(
    request("POST", "bad-json"),
    ["submissions"],
    false,
    400,
    "INVALID_REQUEST",
  );
  await rejected(
    request("POST", "x".repeat(512 * 1024 + 1)),
    ["submissions"],
    false,
    413,
    "REQUEST_TOO_LARGE",
  );
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(1024 * 1024));
      controller.enqueue(new Uint8Array(1));
    },
    cancel() {
      cancelled = true;
    },
  });
  const oversized = request("PUT", stream);
  assert.equal(oversized.headers.has("content-length"), false);
  await rejected(
    oversized,
    ["submissions", jobId, "images", imageId, "chunks", "0"],
    false,
    413,
    "REQUEST_TOO_LARGE",
  );
  assert.ok(cancelled);
  checks++;
  const adminRoutes = [
    ["GET", ["submissions"], undefined, "list"],
    ["GET", ["submissions", jobId], undefined, "status"],
    ["POST", ["submissions"], { version: 1 }, "create"],
    ["POST", ["submissions", jobId, "finalize"], {}, "finalize"],
    ["POST", ["submissions", jobId, "cancel"], { confirm: true }, "cancel"],
    [
      "PUT",
      ["submissions", jobId, "images", imageId, "chunks", "0"],
      new Uint8Array([1, 2, 3]),
      "putChunk",
    ],
    [
      "POST",
      ["submissions", jobId, "images", imageId, "validate"],
      {},
      "validateImage",
    ],
  ];
  for (const [method, segments, body, expected] of adminRoutes) {
    const response = await handleWorkbench(
      request(method, body),
      segments,
      false,
    );
    assert.equal(response.status, expected === "create" ? 201 : 200);
    const payload = await response.json();
    assert.ok(!Number.isNaN(Date.parse(payload.serverNow)));
    const call = fixture.calls.at(-1);
    assert.equal(call.name, expected);
    assert.equal(call.args[0], owner);
    if (expected === "putChunk")
      assert.deepEqual(call.args[4], Buffer.from([1, 2, 3]));
    checks++;
  }
  fixture.failure = new Error("SQL failed: bytea secrets password=do-not-leak");
  const storage = await handleWorkbench(request("GET"), ["submissions"], false);
  assert.equal(storage.status, 503);
  const storageError = await storage.json();
  assert.equal(storageError.code, "STORAGE_UNAVAILABLE");
  assert.ok(!JSON.stringify(storageError).includes("do-not-leak"));
  assert.deepEqual(Object.keys(storageError).sort(), [
    "code",
    "serverNow",
  ]);
  checks++;
  fixture.failure = new WorkbenchServiceError("CAPACITY_EXCEEDED", 413);
  const domain = await handleWorkbench(
    request("POST", {}),
    ["submissions"],
    false,
  );
  assert.equal(domain.status, 413);
  assert.equal((await domain.json()).code, "CAPACITY_EXCEEDED");
  checks++;
  fixture.failure = null;
  await rejected(request("POST", {}, {authorization:"",cookie:"better-auth.session_token=pretend-admin-session"}, true),["jobs","claim"],true,401,"UNAUTHENTICATED");
  for (const authorization of ["", "Bearer short", "Bearer " + "b".repeat(64)])
    await rejected(
      request("POST", {}, { authorization }, true),
      ["jobs", "claim"],
      true,
      401,
      "UNAUTHENTICATED",
    );
  delete process.env.WORKBENCH_CONNECTOR_TOKEN_HASH;
  await rejected(
    request("POST", {}, {}, true),
    ["jobs", "claim"],
    true,
    503,
    "CONNECTOR_UNAVAILABLE",
  );
  process.env.WORKBENCH_CONNECTOR_TOKEN_HASH = createHash("sha256")
    .update(token)
    .digest("hex");
  await rejected(
    request("POST", { leaseId: "invalid" }, {}, true),
    ["jobs", jobId, "heartbeat"],
    true,
    400,
    "INVALID_REQUEST",
  );
  await rejected(
    request("POST", { leaseId, manifestSha256: "invalid" }, {}, true),
    ["jobs", jobId, "receipt"],
    true,
    400,
    "INVALID_REQUEST",
  );
  const connectorRoutes = [
    ["claim", ["jobs", "claim"], {}],
    ["heartbeat", ["jobs", jobId, "heartbeat"], { leaseId }],
    [
      "receipt",
      ["jobs", jobId, "receipt"],
      { leaseId, manifestSha256: manifestHash },
    ],
    ["fail", ["jobs", jobId, "failure"], { leaseId }],
  ];
  for (const [expected, segments, body] of connectorRoutes) {
    const response = await handleWorkbench(
      request("POST", body, {}, true),
      segments,
      true,
    );
    assert.equal(response.status, 200);
    const value = await response.json();
    assert.ok(value.serverNow);
    assert.equal(fixture.calls.at(-1).name, expected);
    assert.equal(fixture.calls.at(-1).args[0], "fixture-server");
    checks++;
  }
  await rejected(
    request("GET", undefined, {}, true),
    ["jobs", jobId, "images", imageId, "chunks", "0"],
    true,
    400,
    "INVALID_REQUEST",
  );
  const chunk = await handleWorkbench(
    request("GET", undefined, { "X-Workbench-Lease": leaseId }, true),
    ["jobs", jobId, "images", imageId, "chunks", "0"],
    true,
  );
  assert.equal(chunk.status, 200);
  assert.deepEqual(Buffer.from(await chunk.arrayBuffer()), values.getChunk);
  assert.equal(chunk.headers.get("content-type"), "application/octet-stream");
  assert.match(chunk.headers.get("cache-control"), /private, no-store/);
  assert.equal(chunk.headers.get("vary"), "Cookie, Authorization");
  assert.equal(chunk.headers.get("x-content-type-options"), "nosniff");
  checks++;
  await rejected(request("GET"), ["different"], false, 404, "NOT_FOUND");
  console.log(`${checks} HTTP boundary checks passed`);
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    delete globalThis.__workbenchHttpFixture;
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
