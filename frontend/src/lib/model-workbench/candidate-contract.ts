export const CANDIDATE_CHUNK_BYTES = 1_048_576;
export const CANDIDATE_IMAGE_BYTES = 2 * 1024 * 1024;
export type CandidateBinding = { submissionId: string; revision: number; manifestSha256: string; classes: { id: string; name: string }[] };
export type CandidateArtifact = CandidateBinding & { version: 1; modelId: string; architecture: "mobilevit_s" | "torchvision.efficientnet_v2_s"; architectureVersion: "timm-1.0.29" | "torchvision-0.28.0"; resizeMode: "stretch" | "aspectfit-blackpad"; format: "safetensors"; classCount: number; inputSize: 224; normalization: "imagenet" | "none"; weightsBytes: number; weightsSha256: string };
export const candidateUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function parseCandidateArtifact(input: unknown, binding?: CandidateBinding): CandidateArtifact {
  const bad = () => { throw new Error("INVALID_ARTIFACT"); };
  if (!input || typeof input !== "object" || Array.isArray(input)) return bad();
  const a = input as CandidateArtifact;
  const keys = ["version","modelId","submissionId","revision","manifestSha256","architecture","architectureVersion","resizeMode","format","classCount","classes","inputSize","normalization","weightsBytes","weightsSha256"];
  if (Object.keys(a).length !== keys.length || Object.keys(a).some(k => !keys.includes(k)) || a.version !== 1 || !candidateUuid(a.modelId) || !candidateUuid(a.submissionId) || !Number.isSafeInteger(a.revision) || a.revision < 0 || !/^[a-f0-9]{64}$/.test(a.manifestSha256) || a.format !== "safetensors" || a.inputSize !== 224 || !["imagenet","none"].includes(a.normalization) || !Number.isSafeInteger(a.weightsBytes) || a.weightsBytes < 1 || a.weightsBytes > (a.architecture === "torchvision.efficientnet_v2_s" ? 128 : 64) * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(a.weightsSha256) || !Array.isArray(a.classes) || a.classes.length < 1 || a.classes.length > 50 || a.classCount !== a.classes.length) return bad();
  if (!(a.architecture === "mobilevit_s" && a.architectureVersion === "timm-1.0.29" && a.resizeMode === "stretch") && !(a.architecture === "torchvision.efficientnet_v2_s" && a.architectureVersion === "torchvision-0.28.0" && a.resizeMode === "aspectfit-blackpad" && a.normalization === "imagenet")) return bad();
  if (a.classes.some(c => !c || Object.keys(c).length !== 2 || !candidateUuid(c.id) || typeof c.name !== "string" || !c.name.trim() || c.name.length > 80 || /[\u0000-\u001f\u007f]/u.test(c.name)) || new Set(a.classes.map(c => c.id)).size !== a.classes.length) return bad();
  if (binding && (a.submissionId !== binding.submissionId || a.revision !== binding.revision || a.manifestSha256 !== binding.manifestSha256 || a.classes.length !== binding.classes.length || a.classes.some((c, i) => c.id !== binding.classes[i]?.id || c.name !== binding.classes[i]?.name))) return bad();
  return a;
}
export type CandidateState = { state: "awaiting_model" | "model_ready" | "model_invalid"; model: CandidateArtifact | null; lastError?: string };
export type CandidatePrediction = { modelId: string; submissionId: string; revision: number; prediction: { id: string; name: string; confidence: number }; probabilities: { id: string; name: string; probability: number }[] };
