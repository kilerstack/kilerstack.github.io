# Compatibility and limits

kilerstack is tested with the real `@supabase/supabase-js` client against a real server: more than 300 end-to-end tests
cover auth, REST, storage, realtime, functions, cron, the panel and the migration tools.
This page lists what works, what does not, and the known gaps.

## Feature matrix

| Area | Status | Notes |
|---|---|---|
| Auth: email and password, magic link, OTP | ✅ | GoTrue, the same server Supabase uses |
| Auth: Google, Apple, GitHub, `signInWithIdToken` | ✅ | Configure in the panel |
| Auth: MFA (TOTP) | ✅ | |
| Auth: phone (SMS) | ✅ | Twilio, Twilio Verify, MessageBird, Textlocal, Vonage: set the provider and its keys in the panel; you need your own account |
| Auth: SAML, Web3 | ❌ | Not available |
| Auth: emails | ⚠️ | Needs SMTP per project. Without it, reset and invite mails are not sent |
| REST (PostgREST), RLS, RPC | ✅ | `max_rows` 1000, exposed schemas configurable |
| Storage: buckets, upload, download, list, move, copy | ✅ | RLS on `storage.objects` and `storage.buckets` |
| Storage: signed URLs, signed uploads, public buckets | ✅ | |
| Storage: image transforms (`render/image`) | ✅ | JPEG, PNG, GIF and WebP sources; the source type is kept (`format=webp` or `avif` is accepted, the answer stays in the source format); 25 MiB and 25 megapixels at most |
| Storage: resumable uploads (TUS) | ✅ | TUS 1.0.0, tested with `tus-js-client`; RLS applies |
| Storage: S3 protocol | ❌ | 501 |
| Realtime: `postgres_changes`, broadcast, presence, private channels | ✅ | One shared Realtime container |
| Realtime: database broadcast (`realtime.send`) | ✅ / ⚠️ | Builtin Realtime: every project. The Supabase container: one project per server |
| Edge Functions | ✅ | Official edge-runtime, secrets, `verify_jwt` |
| `pg_cron`, `pg_net` | ✅ | Replaced by kilerstack (`cron.schedule`, `net.http_post` work) |
| Migrations (`supabase/migrations`) | ✅ | `kilerstack db push` |
| Branching, analytics, vector buckets, AI assistant | ❌ | Out of scope |

## Known gaps

- **Cold Realtime tenant.** With the Supabase Realtime container, the first rows after `SUBSCRIBED` can be missed on a project
  without subscribers. The builtin Realtime does not have this gap. See [Components](./components).
- **Realtime and RLS.** For an INSERT or UPDATE on an RLS table, the row is read again from the table to check access
  (the same SQL as Supabase). A row that is deleted within milliseconds may produce only its DELETE event.
- **Rate limits.** Sign-in, OTP and mail endpoints are limited per client IP and per account (anon key only).
  Limits are kept in memory and reset when the server restarts.
- **Password reset without SMTP** answers 200 and sends nothing. kilerstack warns in the CLI and the panel.
- **Shared trust.** All projects share Postgres roles. Edge Functions receive a database URL with wide rights.
  Isolation holds against users of your apps, not against a hostile project owner.
- **One server.** There is no clustering or failover. Copy the nightly backups off the server.

Found something else? [Open an issue](https://github.com/kilerstack/kilerstack/issues/new/choose).
