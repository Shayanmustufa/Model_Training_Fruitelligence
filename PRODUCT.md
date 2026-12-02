# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Fruit consumers use the public site to identify dates and fruit, understand quality and health guidance, and explore the Fruitelligence concept. Farmers, orchard owners, buyers, distributors, and retailers use the NIC showcase to understand planned workflows. Authorized project administrators use the private portal to manage consented visitor activity, scans, subscriptions, audit records, and model workbench operations.

## Product Purpose

Fruitelligence combines a public NIC showcase with the academic FYP application. Success means the NIC experience presents the project clearly while the existing classifiers, live date detection, accounts, database, admin portal, and model workbench continue to operate as one full stack application.

## Positioning

The product combines date variety identification, fruit identity and quality classification, health-aware guidance, browser live date detection, and an administrator-controlled model workflow in one system. The public orchard dashboard and farmer assistant are explicitly labelled demonstrations.

## Operating Context

The application runs as a Next.js frontend with a FastAPI inference backend. Public pages are used on phones and desktop browsers; live detection is available on supported desktop camera layouts. The public showcase uses local sample data. Consented visitor records and administrative operations use the existing Neon database.

## Capabilities and Constraints

- Keep the FYP repository, backend, model files, model workbench, authentication, database contracts, admin workflows, and improved live demo as the functional source of truth.
- Use the current local NIC interface for the public homepage, `/showcase`, and `/ecosystem`.
- Apply the NIC orchard theme across public, account, authentication, error, and admin surfaces.
- Public NIC content supports English, Urdu, and Arabic with RTL behavior; the protected admin portal remains English.
- Preserve the current manual date and fruit classification behavior and consent rules.
- Do not copy pitching credentials, runtime data, duplicated backend files, or redundant raw assets.

## Brand Commitments

The product name is Fruitelligence. The approved visual authority is the NIC visit website in the sibling `Fruitelligence pitching` project: an orchard-inspired light and dark system with warm produce imagery, Playfair Display for display type, Plus Jakarta Sans for English body copy, and locale-appropriate Arabic and Urdu fonts.

## Evidence on Hand

- Working date and fruit classifiers and browser date detector in `frontend/` and `backend/`.
- Existing protected administration and model workbench in `frontend/src/app/admin/` and `frontend/src/components/admin/`.
- Approved NIC pages, translations, theme tokens, components, and imagery in the sibling `Fruitelligence pitching` project.
- Public dashboard, assistant, notifications, grading, and supply-chain content are demonstrations rather than evidence of production services.

## Product Principles

1. Preserve real classifier and administrative behavior while changing presentation.
2. Label simulations and sample data clearly.
3. Keep health, consent, and administrator data server controlled.
4. Make the public experience understandable across English, Urdu, and Arabic.
5. Keep public exploration approachable while operational administration stays precise.

## Accessibility & Inclusion

Support keyboard navigation, visible focus, reduced motion, responsive layouts, semantic controls, localized accessible labels, and correct RTL text direction. Camera pixels and detector geometry remain unmirrored by interface direction.
