# Directory cleanup record — 2026-11-08

The [move map](directory-migration.json) records 47 moves covering
1277 files and 540,565,954 bytes.
Every destination checksum matched its source immediately after moving, before
the documented path/configuration updates. No project material or dependency
caches were deleted. Only emptied `_scratch` and root `scripts` were removed.

The complete pre-move inventory, file checksums, ignored-file flags, initial
statuses of both Git repositories, original document backups, and completed move
journal are local under `.dev-runtime/cleanup/`. This directory is ignored to
keep local dependency listings and personal/runtime data out of version control.

For reversal, stop only relevant managed processes, review the completed journal,
and invert moves in reverse order. Validate absolute paths stay inside this
workspace and refuse destination collisions. Preserve subsequent edits before
restoring any original document from `text-before`; never overwrite new work.

The independent pitching repository and its history remain intact. Its guides
are authoritative; central copies include a reference banner and rebased links.
[Copy metadata](pitching-reference-copies.json) records the source repository HEAD,
date, source-working-tree SHA-256, and transformed-reference SHA-256. A source
commit alone does not describe uncommitted source edits.

To refresh a copy, read its current authoritative source, replace the reference
body, rebase relative links from the source location to the reference location,
retain the reference banner, and update both checksums, copy date, and source HEAD
in the metadata. Refresh only when intended; no automatic synchronization runs.

Backend code, environment files, original README files, root launchers in active
use, and active model assets are protected by before/after checksums. Existing
uncommitted modifications and deleted agent-skill files are preserved. This
organizational change is not a frontend feature phase and is left uncommitted.
