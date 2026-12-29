# Security rollout — Family Hub

## Before merging
- Confirm Firebase Realtime Database rules restrict reads and writes of /familyHub/$uid/data to the authorized administrator UID, with no permissive ancestor rule. Use the Firebase rules simulator for unauthenticated, other UID, and authorized UID cases. Do not replace unrelated rules.
- Confirm the Firebase Web API key permits Identity Toolkit accounts:lookup.
- Confirm Cloudflare Worker bindings PUSH_STORE and AI_HUB_PROXY, VAPID secrets and daily cron remain configured.
- Verify AI HUB accepts the reduced assistant context, including history, without requiring the previous full family object.
- Export a backup and retain its password securely. Test restore with synthetic data, not the live family database.
- Test on iPhone: sign in, sync, assistant, notifications, logout, sign in again and re-enable notifications. Test network failure without deleting pending changes.
- Review multi-device write conflicts; the current full-object synchronization is not a concurrency-safe design.

## Deployment
Deploy compatible Worker first, then frontend. Verify authenticated and rejected requests. Refresh the push snapshot to replace the previous full-data KV value. Review KV retention and backups separately. Never log tokens or family records.

## Rollback
If authentication, synchronization or push regress, restore the previous Worker version and frontend commit. Preserve Firebase data and avoid restoring an old database snapshot unless data recovery is explicitly necessary.

## Known limitations
Automated tests do not validate production Firebase rules, live Cloudflare settings, Safari behavior or provider availability. Encrypted exports cannot be recovered without their password. Legacy exports remain unencrypted. Logout revocation requires a working network. Full-object synchronization still needs a dedicated reliability phase.
