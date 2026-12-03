import { useEffect, useState } from "react";
import type { OperationAuditPage } from "@/lib/operations/audit";
import type { Command } from "@/lib/operations/workflow";
import styles from "./operations.module.css";

export default function OperationsAudit({ endpoint, preview }: { endpoint?: string; preview: Command[] }) {
  const [before, setBefore] = useState<number>();
  const [page, setPage] = useState<OperationAuditPage>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    setPage(undefined);
    setError("");
    const query = new URLSearchParams({ audit: "1" });
    if (before !== undefined) query.set("before", String(before));
    fetch(`${endpoint}?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("The operation history could not be loaded.");
        const result: OperationAuditPage = await response.json();
        if (!controller.signal.aborted) setPage(result);
      }).catch(() => { if (!controller.signal.aborted) setError("The operation history could not be loaded."); });
    return () => controller.abort();
  }, [endpoint, before, retry]);

  const previewEnd = Math.min(preview.length, before === undefined ? preview.length : before - 1);
  const previewStart = Math.max(0, previewEnd - 25);
  const result = endpoint ? page : {
    entries: preview.slice(previewStart, previewEnd).map((entry, i) => ({
      revision: previewStart + i + 1, recordedAt: entry.at, type: entry.type, target: null, actor: null,
    })).reverse(),
    nextBefore: previewStart > 0 ? previewStart + 1 : null,
  };
  return <section className={styles.card}>
    <h2>Operation history</h2>
    {error ? <><p role="alert">{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></> :
      !result ? <p role="status">Loading operation history…</p> :
      result.entries.length ? <div className={styles.table}><table>
        <thead><tr><th>Revision</th><th>Action</th><th>Target</th><th>Operator</th><th>Recorded (UTC)</th></tr></thead>
        <tbody>{result.entries.map(entry => <tr key={entry.revision}>
          <td>{entry.revision}</td><td>{entry.type.replaceAll("-", " ")}</td><td>{entry.target ?? "—"}</td>
          <td>{entry.actor ?? "—"}</td><td><time dateTime={entry.recordedAt}>{entry.recordedAt.slice(0, 19).replace("T", " ")}</time></td>
        </tr>)}</tbody>
      </table></div> : <p>No operations recorded.</p>}
    <div className={styles.actions}>
      <button type="button" onClick={() => { setBefore(undefined); setRetry(value => value + 1); }}>Latest activity</button>
      {result?.nextBefore != null && <button type="button" onClick={() => setBefore(result.nextBefore ?? undefined)}>Older activity</button>}
    </div>
  </section>;
}
