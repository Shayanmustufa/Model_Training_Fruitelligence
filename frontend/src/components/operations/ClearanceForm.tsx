"use client";

import { useState } from "react";
import { clearanceEvidence, type ClearanceEvidence } from "@/lib/operations/assurance-contract";
import styles from "./operations.module.css";

const text = (data: FormData, name: string) => String(data.get(name) ?? "").trim();

type SourceHarvest = { lot: string; origin?: string; applications?: { substance: string; appliedOn: string }[] };

export default function ClearanceForm({ roots, lots, registeredDocuments, onSubmit, onError }: {
  roots: SourceHarvest[];
  lots: string[];
  registeredDocuments?: boolean;
  onSubmit: (evidence: ClearanceEvidence, file?: File) => void;
  onError: (message: string) => void;
}) {
  const [samples, setSamples] = useState(1);
  const [documents, setDocuments] = useState(1);
  return <form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const raw = {
      ruleVersion: text(data, "rule"), commodity: "dates", entryDate: text(data, "entry"),
      harvests: roots.map((root, i) => ({
        lot: root.lot, origin: text(data, `origin-${i}`), declaration: text(data, `declaration-${i}`),
        applications: text(data, `treatments-${i}`).split(/\r?\n/).filter(line => line.trim()).map(line => {
          const [substance, appliedOn, verified, extra] = line.split(",").map(value => value.trim());
          return { substance, appliedOn, restrictionsVerified: extra === undefined && (verified === "yes" || verified === "no") ? verified === "yes" : null };
        }),
      })),
      samples: Array.from({ length: samples }, (_, i) => {
        const lot = text(data, `lot-${i}`);
        if (!lot) return null;
        const rawResult = text(data, `result-${i}`);
        const value = /^\d+$/.test(rawResult) ? Number(rawResult) : null;
        return {
          lot, substance: text(data, `substance-${i}`), residueDefinition: text(data, `residue-${i}`),
          source: text(data, `source-${i}`), sampledOn: text(data, `sampled-${i}`),
          representative: data.has(`representative-${i}`),
          result: text(data, `qualifier-${i}`) === "below-loq"
            ? { kind: "below-loq", loqMicrogramsPerKg: value } : { kind: "measured", microgramsPerKg: value },
        };
      }).filter(Boolean),
      documents: Array.from({ length: documents }, (_, i) => ({
        code: text(data, `document-${i}`), evidence: text(data, `reference-${i}`),
      })).filter(item => item.code || item.evidence),
    };
    const parsed = clearanceEvidence.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      onError(`${issue.path.join(".") || "Evidence"} · ${issue.message}`);
      return;
    }
    const file = data.get("documentFile");
    onSubmit(parsed.data, file instanceof File && file.size ? file : undefined);
  }}>
    <label>Published rule version<input required name="rule" maxLength={64} /></label>
    <p>Commodity <strong>Dates</strong></p>
    <label>Planned entry date<input required name="entry" type="date" /></label>
    {roots.map((root, i) => <fieldset className={styles.evidenceGroup} key={root.lot}>
      <legend>Source harvest {root.lot}</legend>
      <label>Origin jurisdiction<input required name={`origin-${i}`} maxLength={160} defaultValue={root.origin} /></label>
      <label>Field evidence<select name={`declaration-${i}`} defaultValue="missing">
        <option value="missing">Missing or unverified</option><option value="complete">Approved records verified</option>
      </select></label>
      <label>Treatments<textarea name={`treatments-${i}`} placeholder="Substance, YYYY-MM-DD, yes or no" rows={2}
        defaultValue={root.applications?.map(item => `${item.substance}, ${item.appliedOn}, no`).join("\n")} /></label>
      <p className="text-sm">Use one line per application. The final value indicates whether restricted-use conditions were verified.</p>
    </fieldset>)}
    {Array.from({ length: samples }, (_, i) => <fieldset className={styles.evidenceGroup} key={i}>
      <legend>Lab result {i + 1}</legend>
      <label>Sampled lot<select name={`lot-${i}`}><option value="">Skip this result</option>{lots.map(lot => <option key={lot}>{lot}</option>)}</select></label>
      <label>Substance code<input name={`substance-${i}`} maxLength={160} /></label>
      <label>Residue definition<input name={`residue-${i}`} maxLength={160} /></label>
      <label>Report reference<input name={`source-${i}`} maxLength={500} /></label>
      <label>Sampled on<input name={`sampled-${i}`} type="date" /></label>
      <label>Result qualifier<select name={`qualifier-${i}`}><option value="measured">Measured</option><option value="below-loq">Below quantification limit</option></select></label>
      <label>Result or quantification limit (µg/kg)<input name={`result-${i}`} inputMode="numeric" /></label>
      <label className={styles.check}><input type="checkbox" name={`representative-${i}`} />Representative of this lot</label>
    </fieldset>)}
    <button type="button" disabled={samples >= 150} onClick={() => setSamples(value => value + 1)}>Add lab result</button>
    {registeredDocuments ? <p>The assessment uses documents in this consignment’s register.</p> : <>
    {Array.from({ length: documents }, (_, i) => <fieldset className={styles.evidenceGroup} key={i}>
      <legend>Supporting document {i + 1}</legend>
      <label>Document requirement code<input name={`document-${i}`} maxLength={64} /></label>
      <label>Document reference<input name={`reference-${i}`} maxLength={500} /></label>
    </fieldset>)}
    <button type="button" disabled={documents >= 40} onClick={() => setDocuments(value => value + 1)}>Add document</button>
    </>}
    <label>Private evidence attachment (optional, up to 2 MB)
      <input type="file" name="documentFile" accept=".pdf,.png,.jpg,.jpeg" /></label>
    <button type="submit">Assess evidence</button>
  </form>;
}
