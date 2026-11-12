# Database schema diagrams

Created with Archify on 2026-11-08 from the committed Phase 7 schema at
`0e31e236c5aca8799c048a77ff50d28f7f0ea1fa`.

| Interactive diagram | Contents |
| --- | --- |
| [Full physical schema](../../.archify/erd-neon-schema-20261108-181115/full-schema/full-schema.html) | All 15 tables, 104 physical columns, and 12 foreign-key constraints. |
| [Visitor health and scan records](../../.archify/erd-neon-schema-20261108-181115/visitor-records/visitor-records.html) | Account reference, visitor identity, questionnaire, consent, visits, scan details, and separate subscriptions. |
| [Account and administrator schema](../../.archify/erd-neon-schema-20261108-181115/auth-admin/auth-admin.html) | Better Auth users, credentials, sessions, MFA, verification, rate limiting, administrator membership, settings, and audit records. |

Each standalone HTML supports light/dark themes, zoom, selection, source references,
and export. PK/FK/UK markers show every applicable column key role; SQL types are
preserved. A UK marker may belong to a composite or partial unique index, as
explained in the diagram's constraints cards. Relationship labels give deletion
behavior; the composite scan/session relationship is labelled `same owner` and
documented with its complete two-column FK.

These diagrams describe physical tables, not an active application flow. The schema
has been applied to Neon development. Production migration and application login,
MFA screens, collection, retention, and dashboard integration remain later phases.
The generated Auth timestamp types remain distinct from application `timestamptz`
columns. No stored values, credentials, or health answers are included.

Source paths are pinned to the commit above and were clean when inspected:

- [Application schema](../src/lib/db/schema.ts)
- [Generated Auth schema](../src/lib/db/auth-schema.ts)
- [Migration SQL](../drizzle/0000_quiet_vargas.sql)
- [Runtime grants](../scripts/db-permissions.ts)

Automated schema/evidence, artifact/provenance, and browser checks passed for all
three diagrams. No separate perceptual screenshot review was requested or performed.
Candidates, generation input, and validation receipts are stored alongside each
HTML under `.archify/erd-neon-schema-20261108-181115/`.

The generator reads the committed Drizzle snapshot; regenerate candidates from the
repository root with `python .archify/erd-neon-schema-20261108-181115/build-candidates.py`,
then run Archify `finalize erd` with the candidate, output path, repository root,
and `--quality standard`. Revalidation binds each output to its exact source commit.
