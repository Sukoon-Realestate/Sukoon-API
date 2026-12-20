# Account deletion and retention implementation

Implementation and rollout runbook. Verify production deployment separately before declaring these behaviors live to Google Play.

## Behavior

- New verified in-app closure requests carry a 30-day target date. Existing independent review, sensitive-action verification, settlement blockers and revocation rules remain. The target is an operational SLA, not a guarantee of automatic account approval. An overdue verified active request clears nonessential favorites/saved listings/private notebooks/search-alert details while preserving access needed for existing obligations; staff review remains required to close the account.
- At approved closure: profile PII/social identities/notes/favorites/saved listings/device tokens/non-protected notifications/email-change records are removed or replaced. Search alerts are disabled and their identifying text/filters cleared. Security notifications protected by audit records remain until minimization.
- Completed requests enrolled in this policy have KYC snapshots, notes, document-decision detail and linkable evidence digests erased at the request deadline, retaining only outcome/reviewer/time. Provider files are queued durably; deletion rechecks upload provenance. Unproven assets are held rather than destroying another account's media. API projections expose pending erasure and file exceptions. Cloudinary failures remain retryable.
- Identity retention exceptions require a current closure-reviewer role, a reason, user-facing explanation and review date within 90 days. Released exceptions record the releasing reviewer. A review deadline never silently releases legally needed evidence. Scope and release actions remain audited. Financial/contract/shared dispute records are not bulk-deleted or assigned an invented universal statutory period.
- Closure delivery contact is cleared after successful mail delivery, or at 30 days after closure. Detailed closure text/security-device metadata is minimized 90 days after closure, unless a scoped security exception remains. Minimal audit references remain protected; this is pseudonymization/minimization, not a claim of full anonymization.
- New requests only: old rows retain a NULL policy deadline and are not automatically enrolled into destructive processing. Any historical backfill needs a separate reviewed migration.
- The isolated retention task is admitted in the bounded general-worker maintenance profile. Standalone policy workers execute it on their ten-minute maintenance cycle. No rental/payment worker is enabled. Only explicitly enrolled requests are processed by the added file/mail maintenance path.

## Operations

From backend with the correct runtime configuration:

```
python manage.py account_retention                 # preview only
python manage.py account_retention --apply         # execute an eligible batch
python manage.py account_retention --hold-request REQUEST_UUID --actor REVIEWER_EMAIL --category identity --reason REASON --explanation USER_EXPLANATION --review-in-days 30 --apply
python manage.py account_retention --release-hold HOLD_UUID --actor REVIEWER_EMAIL --apply
```

Review overdue closure and retention-exception counts regularly. Investigate ownership holds and provider failures; do not treat a database-redaction timestamp as proof that every provider asset was deleted. Financial and dispute retention requires case-specific legal/rights-protection deadlines and communication to the user. The implementation does not silently erase contracts or financial records after an assumed five-year period.

### Backup restoration

Export signed tombstones to a private file and securely copy them to storage separate from database backups, after each closure/erasure batch and before any backup restoration:

```
python manage.py account_erasure_manifest --export NEW_PRIVATE_FILE
python manage.py account_erasure_manifest --restore PRIVATE_FILE
python manage.py account_erasure_manifest --restore PRIVATE_FILE --apply
```

The first restore command previews. Apply enforcement to an OFFLINE restored database before exposing API/workers. Verify the report completes and re-run normal retention/provider cleanup. Files are signed with Django's established signing library and private mode 0600; they are not encrypted. Preserve the signing key/fallback keys through restoration/key rotation. A stale or lost manifest cannot enforce deletions it does not contain. No cloud backup expiry or automatic external manifest export has been configured or verified by this change. Verify provider/independent backups, rotate them within the approved maximum 90-day target, and test the restore runbook before claiming that duration publicly.

## Shared policy copy

Canonical Arabic/English text: `backend/core_apps/users/privacy_policy.json`. The mobile public privacy API appends the same copy with updated revision/date. The landing predev/prebuild syncs a generated JSON copy into its own source tree; do not edit that generated copy. Deploy backend/migrations/workers first, then rebuild/deploy landing against the updated API. Check both languages and invalidate/revalidate older legal-page caches. The public copy labels 30/90 days as targets and explicitly qualifies backups and legally retained records; it is not evidence of verified hosting retention.

## Validation

- Backend retention, closure, background admission and public-page tests: 46 passed, 1 PostgreSQL concurrency test skipped on SQLite. Included real migrations, identity/file retry/provenance, holds, dry run, old-row exclusion, contact/security minimization and signed restore enforcement.
- Additional focused post-review checks recorded in `/tmp/sukoon-privacy-last-tests.log` (schema created directly for speed).
- Landing TypeScript check and production build passed.
- `makemigrations --check --dry-run` and `git diff --check` passed.
- No production data has been erased by this implementation session. Production PostgreSQL concurrency/worker execution and hosting backup retention remain unverified.

## Deployment checklist

Push the reviewed change with an authorized GitHub account. Verify the backend schema and worker rollout, deploy/rebuild the landing component, and inspect the live Arabic/English privacy and deletion URLs. Verify provider backup retention and external tombstone exports separately. Do not commit credentials or mark Google Play Privacy policy/Data safety complete based solely on a local build.
