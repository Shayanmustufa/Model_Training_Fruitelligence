# Administrator access from the user sign-in page

**Date:** 2026-11-13

**Status:** Implemented locally as an accounts/access Phase 8 follow-up; verification below. Not deployed.

## Goal

Make the administrator portal easy to discover from `/login` by adding a clearly
labelled administrator section beneath the existing user sign-in form. Keep
username/password account sign-in and administrator email/pattern sign-in as
their existing independent flows.

## Current behavior

- [User sign-in page](../src/app/login/page.tsx) renders
  [BasicAuthForm](../src/components/auth/BasicAuthForm.tsx) within
  [AuthShell](../src/components/auth/AuthShell.tsx). The form is shared with
  registration and currently offers registration and guest navigation.
- [Administrator sign-in](../src/app/admin/login/page.tsx) already renders
  [AuthForm](../src/components/auth/AuthForm.tsx) with email and
  [PatternLock](../src/components/auth/PatternLock.tsx).
- The existing header [account link](../src/components/auth/AuthNavLink.tsx)
  can direct an authenticated administrator to `/admin`, but it does not make
  administrator sign-in discoverable to someone currently signed out.
- Administrator membership, verified email, pattern verification, rate limits
  and eight-hour absolute/thirty-minute idle limits remain server-enforced.

## Proposed experience

Keep the current single-column sign-in layout. Below the user form, show a
separate, quieter section with:

> **Administrator access**
>
> Manage the portal and model workbench with your administrator account.
>
> **Administrator sign in**

The action is a normal same-tab link to `/admin/login`. The administrator page
continues to present its existing email and pattern form. Add a small
**Back to user sign in** link to `/login` beneath that form.

The new section is visible to everyone visiting `/login`, including on mobile.
It advertises an existing protected route; it does not grant administrator
membership. Render it without an additional account lookup or session probe.
An existing public-account session must never be treated as administrator proof.

## Scope and constraints

- Place the new section in the user login page composition, outside the user
  `<form>`, so it does not submit that form or require credentials first.
- Keep it out of the shared registration form and global auth shell; it should
  not appear automatically on registration, account or other auth pages.
- Use a labelled `<section>` with an `h2` after the existing page `h1`, a short
  explanation, and a descriptive Next.js `Link` styled as a secondary action.
- Reuse existing theme tokens, spacing, border treatment and focus styling.
  Keep ordinary user sign-in visually primary. Avoid adding tabs, a modal,
  duplicated pattern controls or a second login form to `/login`.
- Use the fixed `/admin/login` destination. Preserve the public login page's
  existing safe `next`/`returnTo` handling without forwarding those parameters
  or entered username/password values into the admin flow.
- Preserve administrator authorization on `/admin` and every admin API endpoint.
  Keep the recovery pattern and all credentials server-only.
- No backend, database, role-provisioning, session-policy, README or independent
  pitching application changes are needed.

## Accessibility and localization

- Provide a visible keyboard focus ring, logical DOM/tab order and a link target
  at least 44 pixels high, with adequate spacing from adjacent actions.
- Make the heading and link meaningful to screen readers; decorative icons,
  if used, are hidden from assistive technology. Meaning must not rely on color.
- Allow copy to wrap and controls to fit at 320/390-pixel widths and 200% zoom.
- Add English, Urdu and Arabic `next-intl` keys, for example
  `auth.adminEntry.title`, `description`, `signIn`, and `backToUserSignIn`.
  Translate all new UI copy and use logical start/end spacing for RTL layouts.
- Verify that reaching and using the existing pattern interface remains
  possible with the keyboard as well as pointer/touch input.

## Implementation increment

Implement this as one small frontend increment after plan review:

1. Update [the user login page](../src/app/login/page.tsx) to obtain server-side
   translations and render the new section after `BasicAuthForm`.
2. Update [the administrator login page](../src/app/admin/login/page.tsx) to
   render the translated return link without modifying `AuthForm` behavior.
3. Add matching keys to [English](../messages/en.json),
   [Urdu](../messages/ur.json) and [Arabic](../messages/ar.json).
4. Validate the flows and layout, then run the production build, i18n check,
   targeted lint and relevant existing authentication checks. Fix failures,
   commit with the accounts/access follow-up's `feat(phase-8): ...` convention,
   and stop for review. This is part of the existing accounts/access work;
   it does not advance or reuse the model-workbench phase numbers.

## Acceptance criteria

- A signed-out visitor can find Administrator access on `/login` and reach
  `/admin/login` with one action, without entering public-user credentials.
- The administrator page retains email/pattern authentication and offers a
  working return link to user sign-in.
- Valid public login still returns to its existing safe destination;
  registration and guest navigation work as before.
- A signed-in public user, disabled administrator, invalid pattern or expired
  administrator session gains no additional access from the new entry section.
- Direct `/admin` and admin API protections still reject unauthorized requests;
  valid enabled administrators retain their existing portal access.
- English desktop at 1440/768 pixels and all three languages at mobile widths
  have no horizontal overflow. Check keyboard focus, screen-reader naming,
  200% zoom and RTL spacing. Inspect actual browser screenshots.
- `npm.cmd run build`, `npm.cmd run i18n:check`, targeted ESLint and relevant
  existing auth checks pass. No new authentication mechanism is introduced.

## Delivery

The public login page now renders the labelled administrator section after its
existing user form. Its fixed same-tab link opens the unchanged administrator
email/pattern sign-in flow; that page has a translated return link. English,
Urdu and Arabic copy uses `auth.adminEntry` keys. Both links provide 44-pixel
minimum targets and existing focus styling. No additional account fetch, shared
form change, backend change or access-policy change was needed.

Validation passed:

- FYP production build, TypeScript, i18n check and targeted ESLint.
- Existing `test:auth` and `test:basic-auth` suites, covering administrator
  membership/pattern/session protections and public account/password behavior.
- 69 actual-page browser checks against the built application: English desktop
  at 1440/768 pixels, English/Urdu/Arabic at 390/320 pixels, desktop 200% content
  zoom, labelled section placement, 44-pixel links, keyboard navigation in both
  directions, keyboard pattern selection and registration exclusion. No real
  authentication was submitted through the browser runner; existing auth suites
  exercise credential verification and access rules. Screenshots were reviewed.

Additional stress checks at 200% CSS zoom on phone-sized viewports found an
existing shared-header overflow. The new navigation remains contained. The
shared auth shell and pattern control were preserved; that header issue remains
a separate accessibility follow-up. The existing native Next SWC warning also
remains; its WASM fallback completed the production build successfully.

No deployment or push is included. Stop after the implementation commit for review.
