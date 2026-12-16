# Journekin commercial launch — approved 16 December 2026

This dated addendum extends MASTER_SPECIFICATION.md; preserve the private family application and all existing travel records. The consumer service remains free. The operator portal is not a family-facing feature.

## Ownership and release
- Registrar domain: journekin.com; customer HTTPS origin https://journekin.com; operator origin https://admin.journekin.com. No additional domain purchases.
- Keep existing GitHub, Supabase and Vercel projects for now. Verify live branch and commit, staged production build, exact auth redirect allowlist, Google OAuth origin and private preview protection before public assignment. Do not route a new domain to a stale production build.
- Verify Android/iOS standalone install, app icon, camera/permission allow and deny, Google Photos, draft recovery, maps at desktop/mobile zoom, and personal Passport against real authorised data. Do not cache authenticated API responses, private media or signed URLs in a service worker.
- Prepare Google Play packaging/listing, privacy/data safety review and testing before any account purchase or store submission. Prepare Apple readiness after Android; no extra fees or legally binding declarations without approval.

## Admin V1
The operator UI is selected only at the admin hostname or the established protected develop origin with ?admin=1 (also localhost for development). It does not mount the consumer application's household data loading workflow. The server's role registry is separate from atlas membership, private schema with RLS and no client grants. The read-only aggregate RPC checks a verified signed-in platform administrator, audits successful reads, and returns counts only. There are no UI role-management or impersonation features.

Provision the first owner via a privileged database operation only after independently matching the approved owner to exactly one verified existing Auth account. Never grant platform access from client metadata or household roles. Do not include an email or UUID in the repository. Review staff MFA, revocation and security log retention before public operator access.

The overview counts existing auth accounts, confirmed accounts, recent registrations, recent sign-ins, atlases, family atlases, trips, trip photos and memories. Sign-in recency is **not MAU**. No revenue, retention or usage estimates are fabricated. No household content, coordinates, names or media URLs are returned. The audit actor is restricted security metadata, not product analytics.

## Measurement and commercial follow-on
- Define a lawful, privacy-minimising measurement baseline, opt-in where required, before launch. Use allowlisted coarse events and aggregation; no children's profiles, trip IDs, locations, photos, messages or raw referrer URLs. Restrict any pseudonymous activity records with retention/deletion controls. Distinguish opted-in activity and true account totals.
- Measure DAU/MAU, cohorts/retention, active families, aggregate feature usage, acquisition/referrals. Display unavailable metrics honestly; define UTC dates, denominators, event deduplication and data quality.
- Add least-privilege partner, affiliate, sponsorship, campaign, support, integration health, revenue and costs administration. Clearly distinguish entered figures, tracked clicks, confirmed conversions and actual reconciled revenue. No ads or partner commitments without approval; no profiling children.
- Document transferable code, DNS, authentication, deployment, backups and recovery, export, licences, third-party agreements, business emails and developer-account ownership. No account or personal-data transfer without approval.

## Regression and release gate
Run typecheck, existing scripts/test-journekin.cjs, production build; execute supabase/tests/journekin_admin_foundation.sql as database maintainer after migration and owner bootstrap. Tests roll back their audit entries. Verify ordinary and anonymous access is refused and owner receives only the defined aggregate fields. A passing build is not signed-in device evidence. Do not mark the commercial launch complete until independently verified.

## Authentication release gate (16 December 2026)
- Retire the shared-backend review-code endpoint: a browser Origin header is not a trusted security boundary, especially for a shortcut that issues tokens to a privileged account. The replacement endpoint always returns HTTP 410 without accessing Auth. Use normal email sign-in on the protected develop preview. Existing sessions are not revoked by this change; audit and rotate any legacy review credentials outside the repository as appropriate.
- Canonical consumer callback https://journekin.com/; operator callback https://admin.journekin.com/; established develop callback with /?admin=1 for staff; consumer connection invitations append /?connectionInvite=1. Verify exact Supabase allowlist and email delivery before production. Google Photos OAuth must allow the canonical consumer origin; do not broaden to arbitrary origins. Keep operator MFA and actual browser tests as release gates.
- Run node scripts/test-launch-auth.cjs with the existing mobile and Passport regression scripts. A passing stub test is not a live endpoint test; confirm deployed function version separately.
