import type { DetectionBox } from "@/hooks/useDateDetector";
import type { LiveClassifyResult } from "@/components/layout/LiveDemoLayout";

export const LIVE_CLASSIFICATION_SETTINGS = {
  minCaptureIntervalMs: 500,
  requestTimeoutMs: 10_000,
  cropPadding: 0.1,
  jpegQuality: 0.85,
  continuityIoU: 0.3,
  strongConfidence: 75,
  strongMargin: 20,
  confirmationSamples: 2,
  diagnostics: process.env.NODE_ENV === "development",
};

export interface CropRegion { x: number; y: number; width: number; height: number }

/** Inverse of centered object-fit: cover, including its cropped overflow. */
export function centeredCoverCrop(
  box: DetectionBox, naturalWidth: number, naturalHeight: number,
  displayWidth: number, displayHeight: number, padding = 0.1,
): CropRegion | null {
  if (![naturalWidth, naturalHeight, displayWidth, displayHeight].every(v => Number.isFinite(v) && v > 0) ||
      ![box.x1, box.x2, box.y1, box.y2, padding].every(Number.isFinite) || padding < 0) return null;
  const scale = Math.max(displayWidth / naturalWidth, displayHeight / naturalHeight);
  const offsetX = (displayWidth - naturalWidth * scale) / 2;
  const offsetY = (displayHeight - naturalHeight * scale) / 2;
  const left = (box.x1 - offsetX) / scale;
  const right = (box.x2 - offsetX) / scale;
  const top = (box.y1 - offsetY) / scale;
  const bottom = (box.y2 - offsetY) / scale;
  if (right <= left || bottom <= top) return null;
  const pad = Math.min(right - left, bottom - top) * padding;
  const x = Math.max(0, Math.min(naturalWidth, Math.floor(left - pad)));
  const y = Math.max(0, Math.min(naturalHeight, Math.floor(top - pad)));
  const x2 = Math.max(0, Math.min(naturalWidth, Math.ceil(right + pad)));
  const y2 = Math.max(0, Math.min(naturalHeight, Math.ceil(bottom + pad)));
  return x2 > x && y2 > y ? { x, y, width: x2 - x, height: y2 - y } : null;
}

export function boxIoU(a: DetectionBox, b: DetectionBox): number {
  const intersection = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) *
    Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  const union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - intersection;
  return union > 0 ? intersection / union : 0;
}

export interface LiveFrame { blob: Blob; width: number; height: number }

export async function captureLiveFrame(
  video: HTMLVideoElement, box: DetectionBox | null,
  settings = LIVE_CLASSIFICATION_SETTINGS,
): Promise<LiveFrame | null> {
  if (!video.videoWidth || !video.videoHeight) return null;
  const region = box ? centeredCoverCrop(box, video.videoWidth, video.videoHeight,
    video.clientWidth, video.clientHeight, settings.cropPadding) :
    { x: 0, y: 0, width: video.videoWidth, height: video.videoHeight };
  if (!region) return null;
  const canvas = document.createElement("canvas");
  canvas.width = region.width;
  canvas.height = region.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, region.x, region.y, region.width, region.height, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob ?
    { blob, width: canvas.width, height: canvas.height } : null), "image/jpeg", settings.jpegQuality));
}

interface ResponseWithTiming { data: LiveClassifyResult; serverTiming: string | null }
interface LiveClassificationPorts {
  capture: (box: DetectionBox | null) => Promise<LiveFrame | null>;
  request: (frame: LiveFrame, signal: AbortSignal) => Promise<ResponseWithTiming>;
  publish: (result: LiveClassifyResult | null) => void;
  retrying: (retrying: boolean) => void;
  canCapture: () => boolean;
  now?: () => number;
  schedule?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  unschedule?: (id: ReturnType<typeof setTimeout>) => void;
  debug?: (event: string, details: Record<string, unknown>) => void;
}

/** One owner holds encoding AND the request. Invalidations cannot restart either in parallel. */
export class LiveClassificationController {
  private active = false;
  private lifecycle = 0;
  private generation = 0;
  private box: DetectionBox | null = null;
  private fallback = false;
  private busy = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private abort: AbortController | null = null;
  private lastCapture = -Infinity;
  private proposed: string | null = null;
  private confirmations = 0;
  private accepted: string | null = null;
  private readonly now;
  private readonly schedule;
  private readonly unschedule;

  constructor(private readonly ports: LiveClassificationPorts, private readonly settings = LIVE_CLASSIFICATION_SETTINGS) {
    this.now = ports.now ?? (() => performance.now());
    this.schedule = ports.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    this.unschedule = ports.unschedule ?? (id => clearTimeout(id));
  }

  private log(event: string, details: Record<string, unknown> = {}) {
    if (process.env.NODE_ENV === "development" && this.settings.diagnostics) this.ports.debug?.(event, details);
  }

  private clear() {
    this.proposed = null;
    this.confirmations = 0;
    this.accepted = null;
    this.ports.publish(null);
    this.ports.retrying(false);
  }

  private invalidate(reason: string) {
    this.generation++;
    this.abort?.abort();
    this.clear();
    this.log("invalidate", { reason, generation: this.generation });
  }

  setTarget(box: DetectionBox | null, fallback: boolean) {
    if (fallback !== this.fallback) this.invalidate("fallback-transition");
    else if (this.box && !box) this.invalidate("box-lost");
    else if (box && this.box && boxIoU(this.box, box) < this.settings.continuityIoU) this.invalidate("box-replaced");
    this.fallback = fallback;
    this.box = box ? { ...box } : null;
    this.queue();
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.lifecycle++;
    this.queue();
  }

  stop() {
    this.active = false;
    this.lifecycle++;
    if (this.timer !== null) this.unschedule(this.timer);
    this.timer = null;
    this.box = null;
    this.fallback = false;
    this.invalidate("exit");
  }

  private queue() {
    if (!this.active || this.busy || this.timer !== null) return;
    // A healthy detector with no target waits for setTarget rather than sending the whole scene.
    if (!this.fallback && !this.box) return;
    const delay = Math.max(0, this.settings.minCaptureIntervalMs - (this.now() - this.lastCapture));
    this.timer = this.schedule(() => { this.timer = null; void this.tick(); }, delay);
  }

  private async tick() {
    if (!this.active || this.busy || (!this.fallback && !this.box)) return;
    if (!this.ports.canCapture()) {
      this.timer = this.schedule(() => { this.timer = null; void this.tick(); }, this.settings.minCaptureIntervalMs);
      return;
    }
    this.busy = true; // Acquire before the asynchronous JPEG encode.
    const lifecycle = this.lifecycle;
    const generation = this.generation;
    const current = () => this.active && lifecycle === this.lifecycle && generation === this.generation;
    const controller = new AbortController();
    this.abort = controller;
    let deadline: ReturnType<typeof setTimeout> | null = null;
    let timedOut = false;
    let requestStarted: number | null = null;
    this.lastCapture = this.now();
    try {
      const frame = await this.ports.capture(this.fallback ? null : this.box);
      const encodeMs = this.now() - this.lastCapture;
      if (!current()) { this.log("discard", { stage: "encode", generation }); return; }
      if (!frame) { this.clear(); return; }
      this.log("encode", { encodeMs, bytes: frame.blob.size, width: frame.width, height: frame.height });
      requestStarted = this.now();
      const timeout = new Promise<never>((_, reject) => {
        deadline = this.schedule(() => {
          timedOut = true;
          // Cancels client fetch; server inference may already be running.
          controller.abort();
          reject(new Error("Live classification request timed out"));
        }, this.settings.requestTimeoutMs);
      });
      const { data, serverTiming } = await Promise.race([this.ports.request(frame, controller.signal), timeout]);
      this.log("request", { requestMs: this.now() - requestStarted, serverTiming });
      if (!current()) { this.log("discard", { stage: "response", generation }); return; }
      const probabilities = data?.all_probabilities;
      const validProbabilities = probabilities && typeof probabilities === "object" &&
        !Array.isArray(probabilities) && Object.values(probabilities).length > 0 &&
        Object.values(probabilities).every(value => Number.isFinite(value) && value >= 0 && value <= 100);
      if (!data || data.is_date === false || !data.variety || !Number.isFinite(data.confidence) ||
          data.confidence < 0 || data.confidence > 100 || !validProbabilities) {
        this.clear();
        this.ports.retrying(true);
        this.log("decision", { decision: "rejected" });
        return;
      }
      if (this.accepted && this.accepted !== data.variety) {
        this.accepted = null;
        this.ports.publish(null);
      }
      this.confirmations = this.proposed === data.variety ? this.confirmations + 1 : 1;
      this.proposed = data.variety;
      const scores = Object.values(data.all_probabilities ?? {}).filter(Number.isFinite).sort((a, b) => b - a);
      const margin = scores.length >= 2 ? scores[0] - scores[1] : -Infinity;
      const strong = data.confidence >= this.settings.strongConfidence && margin >= this.settings.strongMargin;
      const confirmed = strong || this.confirmations >= this.settings.confirmationSamples;
      this.log("decision", { variety: data.variety, confidence: data.confidence, margin, confirmed, strong, samples: this.confirmations });
      this.ports.retrying(false);
      if (confirmed) { this.accepted = data.variety; this.ports.publish(data); }
    } catch (error) {
      if (current() && (timedOut || !controller.signal.aborted)) {
        this.clear();
        this.ports.retrying(true);
        this.log("request-error", { timedOut, requestMs: requestStarted === null ? null : this.now() - requestStarted, error: String(error) });
      } else this.log("discard", { stage: "aborted", generation });
    } finally {
      if (deadline !== null) this.unschedule(deadline);
      // This controller never releases ownership until its own encode/request settles.
      if (this.abort === controller) this.abort = null;
      this.busy = false;
      this.queue();
    }
  }
}
