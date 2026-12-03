export type OperationAuditEntry = {
  revision: number;
  type: string;
  target: string | null;
  actor: string | null;
  recordedAt: string;
};

export type OperationAuditPage = { entries: OperationAuditEntry[]; nextBefore: number | null };
