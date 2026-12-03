import type { Command } from "./workflow";

export const operationRoles = ["farmer", "supervisor", "warehouse", "processor", "compliance", "dispatch", "auditor"] as const;
export type OperationRole = typeof operationRoles[number];
export type OperationAction = Command["type"] | "read" | "read-attachment" | "read-audit";
export type SiteAssignment = { siteId: string; role: OperationRole };
export type OperationActor = { userId: string; assignments: SiteAssignment[] };

const readers = operationRoles;
const permissions: Record<OperationAction, readonly OperationRole[]> = {
  read: readers,
  "read-attachment": ["dispatch", "compliance", "supervisor", "auditor"],
  "read-audit": ["supervisor", "compliance", "auditor"],
  boundary: ["supervisor"],
  "save-plot": ["supervisor"],
  "add-planting": ["supervisor"],
  "start-cycle": ["supervisor"],
  report: ["farmer"],
  submit: ["farmer"],
  "withdraw-report": ["supervisor"],
  review: ["supervisor"],
  stage: ["supervisor"],
  harvest: ["farmer", "supervisor"],
  "field-observation": ["farmer", "supervisor"],
  "finish-harvest": ["farmer", "supervisor"],
  "amend-harvest-evidence": ["supervisor"],
  pickup: ["warehouse"],
  facility: ["supervisor"],
  "storage-bin": ["warehouse"],
  receipt: ["warehouse"],
  "close-transfer": ["supervisor"],
  relocate: ["warehouse"],
  "reverse-move": ["warehouse"],
  "record-count": ["warehouse"],
  "review-count": ["supervisor"],
  "catalog-add": ["supervisor"],
  "catalog-link-variety": ["supervisor"],
  "catalog-retire": ["supervisor"],
  "catalog-merge": ["supervisor"],
  "start-run": ["processor"],
  "run-step": ["processor"],
  process: ["processor"],
  "review-quality": ["compliance"],
  pack: ["processor"],
  "pack-mixed": ["processor"],
  shipment: ["dispatch"],
  "shipping-details": ["dispatch"],
  "shipment-document": ["dispatch", "compliance"],
  "withdraw-shipment-document": ["dispatch", "compliance"],
  "cancel-shipment": ["dispatch"],
  "return-packages": ["warehouse"],
  "review-return": ["compliance"],
  evaluate: ["compliance"],
  assess: ["compliance"],
  release: ["compliance"],
  dispatch: ["dispatch"],
  deliver: ["dispatch"],
  recall: ["compliance"],
  "revoke-label": ["compliance"],
  "replace-label": ["compliance"],
};

export function canOperate(actor: OperationActor, action: OperationAction, siteIds: readonly string[]) {
  const allowedRoles = permissions[action];
  return !!actor.userId && !!allowedRoles && siteIds.length > 0 && siteIds.every(siteId => !!siteId &&
    actor.assignments.some(assignment => assignment.siteId === siteId && allowedRoles.includes(assignment.role)));
}
