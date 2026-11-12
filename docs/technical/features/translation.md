# Translation

The web UI supports English, Urdu, and Arabic, including right-to-left layout and locale-specific fonts. The feature translates interface text and display labels; model class names and backend request values remain stable.

## Architecture and key files

| Part | Responsibility |
| --- | --- |
| [request.ts](../../../frontend/src/i18n/request.ts), [next.config.ts](../../../frontend/next.config.ts) | Configure `next-intl` and choose `en`, `ur`, or `ar` from the `locale` cookie; unknown values fall back to English. |
| [layout.tsx](../../../frontend/src/app/layout.tsx), [globals.css](../../../frontend/src/app/globals.css) | Load messages, wrap client components in `NextIntlClientProvider`, set HTML `lang`/`dir`, select Noto fonts for Urdu and Arabic, and translate page metadata. |
| [LanguageSwitcher.tsx](../../../frontend/src/components/layout/LanguageSwitcher.tsx), [Navbar.tsx](../../../frontend/src/components/layout/Navbar.tsx) | Write the locale cookie and refresh the current page. |
| [en.json](../../../frontend/messages/en.json), [ur.json](../../../frontend/messages/ur.json), [ar.json](../../../frontend/messages/ar.json) | Hold namespaced UI strings and interpolation templates. |
| [check-i18n.mjs](../../../frontend/scripts/check-i18n.mjs) | Check matching keys and detect some untranslated values with exceptions for names and numbers. |

The standalone [frontend-local catalogs](../../../frontend-local/messages) and [display adapters](../../../frontend-local/src/lib/classifierDisplay.ts) extend the same pattern to newer review-app screens and model-result labels. That app is currently git-ignored.

## API and data flow

There is no translation HTTP endpoint. The switcher sets `locale=<en|ur|ar>` with `path=/` and a one-year `max-age`, then calls `router.refresh()`. On the next server render, `request.ts` validates the cookie and imports the matching catalog. The root layout supplies those messages to client components, which use `useTranslations` or server translation helpers. The URL path does not change when the language changes.

The backend date and fruit APIs continue to use canonical class names such as `Ajwa` and `Apple`. Translation belongs in display code so lookups and health rules receive the original identifiers.

## Configuration and dependencies

- `next-intl` is wired through the Next.js plugin; no translation service or environment variable is required.
- `next/font/google` supplies Noto Nastaliq Urdu and Noto Naskh Arabic; `dir="rtl"` applies to Urdu and Arabic.
- Run `npm run i18n:check` from `frontend/` to check catalog consistency. This script cannot prove that every hardcoded UI string has been converted.

## Journey

- **Problem and approach:** Phase 6 of the [frontend plan](../../fyp/plans/mom_1_1_frontend_plan.md) called for full-page EN/UR/AR support. `ad1e908` introduced the cookie-based locale selection, provider, metadata, fonts, and switcher. The cookie approach keeps the existing route structure while refreshing translated content.
- **Incremental conversion:** `f60c403` moved static sections into catalogs; `25837bb` handled classifier, health modal, and live panel text. `b7d5001` and `61149c7` fixed additional untranslated strings and added the catalog check.
- **Trade-offs and remaining bugs:** The tracked `frontend/` still contains hardcoded user-facing text, including camera controls and classifier headings, so the Phase 6 goal is not fully met there. The check script catches key drift and repeated English values, but it does not scan all JSX text or assess translation quality. The standalone app adds display adapters and broader checks; those changes have no Git history in this checkout.

Journey evidence comes from commit diffs and current source. PR descriptions were unavailable during this review.
