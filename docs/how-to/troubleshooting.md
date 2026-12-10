# Troubleshooting

Find the message you see, learn the cause, and apply the fix. The messages on this page come from kilerstack's code and tests.

## How to read the codes

| Code | Who answers | Meaning |
|---|---|---|
| 401 | Project gateway | The `apikey` is missing or not valid for this project. |
| 401 | Admin API | The admin token or session is missing, wrong or expired. |
| 401 | Edge Function | `verify_jwt` is on and the JWT is missing or not valid. |
| 403 | Admin API | The cookie session failed the CSRF or origin check. |
| 403 | Storage | Row level security or the role of the key refuses the action. |
| 429 | Project gateway | Rate limit for the anon key. Wait for `Retry-After`. |
| 429 | Admin login | Too many wrong passwords. |
| 503 | Project gateway | The project is not running. |

## Project API (gateway)

| Symptom | Cause | Fix |
|---|---|---|
| 401 `No API key found in request` | The request has no `apikey` header or `?apikey=` parameter. | Send `apikey: <anon key>`. `supabase-js` does it for you. |
| 401 `Invalid authentication credentials` | The key is signed with another JWT secret, belongs to another project, or the keys were rotated. | Copy the keys again. See [Keys and URLs](/how-to/keys-and-urls). After a move from Supabase cloud, create the project with the cloud secret: `kilerstack project create <name> --jwt-secret <secret>`. |
| 401 with a role other than `anon` or `service_role` | The gateway only accepts these two roles as `apikey`. | Use the anon or service role key as `apikey`. Send user tokens in `Authorization`. |
| 404 `Not found` / `Use /p/<ref>/... or <ref>.<base domain>.` | The URL has no project. | Use `<server>/p/<ref>` (path mode) or `https://<ref>.<base domain>` (host mode). |
| 404 `Project not found` | The ref is wrong, or the project is deleted. | Run `kilerstack project list`. |
| 503 `Project is not running` (detail `status: ...`) | The project is stopped or half created. | `kilerstack project start <ref>`. See [Start, stop and delete a project](/how-to/start-stop-delete-project). |
| 501 `storage is not available on this server` (also `functions`, `realtime`) | That feature is not loaded in this build. | Update kilerstack. See [Update and roll back](/how-to/update-and-rollback). |
| 429 `Request rate limit reached` (`over_request_rate_limit`) | The anon key hit a limit. Per client IP and project: 30 sign-ins and 30 code checks per minute, 10 each of sign-up, recover, OTP, magic link and resend per minute. Per account: 10 password sign-ins per 5 minutes, 10 code checks per 10 minutes, 5 mails per 10 minutes. | Wait for the `Retry-After` seconds. The service role key is exempt. The counters reset when kilerstack restarts. |
| Browser blocks the call (CORS) | The request did not reach the gateway: wrong URL, or a proxy or firewall in front answered. The gateway itself sends `Access-Control-Allow-Origin: *` and allows the requested headers. | Test the URL with curl. Check the reverse proxy. For functions, do not add your own CORS headers: the gateway removes them. |
| `permission denied for table X` | The role (`anon` or `authenticated`) has no grant on the table. | Grant it in SQL, then add RLS policies. See [Tables and RLS](/how-to/tables-and-rls). |
| `new row violates row-level security policy for table "X"` | An RLS policy refuses the write. | Fix the policy or the `WITH CHECK` clause. Test in the SQL editor with **Run as** the user. |
| A table returns `[]` for signed-in users | RLS is on and no policy matches. | Add a policy. The Security Advisor lists `RLS Enabled, No Policy`. See [Logs and advisors](/how-to/logs-and-advisors). |
| New table or column is missing from the API | PostgREST has an old schema cache. | `NOTIFY pgrst, 'reload schema';` `db push` does this for you. |

## Admin API and CLI

| Symptom | Cause | Fix |
|---|---|---|
| `error: KILERSTACK_TOKEN is not set (create one with: kilerstack token create <name>)` | The CLI has no token. | `kilerstack token create <name>`, then `export KILERSTACK_TOKEN=...`. See [Admin tokens](/how-to/admin-tokens). |
| `admin login failed (401)` | The CLI tried the admin password and it was wrong. | Set `KILERSTACK_URL` and `KILERSTACK_TOKEN`. Without them the CLI talks to the local default server. |
| 401 `invalid admin token` | The token is wrong or revoked. A token starts with `gbt_`. | Create a new token. |
| 401 `not logged in` / `session expired` | A cookie session is missing or old. | Log in again. |
| 403 `missing or wrong X-CSRF-Token` | A cookie session wrote without the CSRF token. | Send `X-CSRF-Token` from the login answer, or use a Bearer token. |
| 403 `cross-origin request refused` | The `Origin` header does not match the host. | Call the API from the same origin, or use a Bearer token. |
| 401 `wrong password` | Wrong admin password. | The password is in `<data dir>/.admin_password` unless you set `KILERSTACK_ADMIN_PASSWORD`. |
| 429 `too many attempts` | Five wrong passwords lock the login for 15 minutes. | Wait for `Retry-After`. |
| `name is required (max 64 chars)` (400) | Project name is empty or too long. | Fix the name. |
| `jwt_secret must have at least 32 chars` (400) | The secret is short. | Use 32 characters or more. |
| `ref already exists` / `ref "X" already exists` | The ref is in use. | Pick another ref. |
| `no free ports left in A-B` | The port range of this instance is full. | Raise the range in `KILERSTACK_PORT_RANGE` (for example `8000-8999`), then restart. Delete projects you do not use. |
| `X not healthy after <time>:` and logs | A project container did not pass its health check. | Read the logs in the message. Check memory, the disk and Docker. Then `kilerstack project start <ref>`. |
| `builtin auth is not healthy: ...` | The builtin Auth of a project failed to start. | Read **Logs > Auth**. Settings that fail to load keep the old instance. |

## Docker and startup

| Symptom | Cause | Fix |
|---|---|---|
| `docker is not reachable: ...` at start | Docker is not running, or kilerstack cannot reach it. | Start Docker. Check that the user runs `docker version`. |
| Panel: `Docker is not reachable.` | Docker stopped while kilerstack runs. | Start Docker. Project status shows again. |
| `secrets: ...` at start | kilerstack cannot write `<data dir>`. | Check the permissions of the data directory. |
| `docker is not reachable` from `/api/admin/logs/entries` (503) | Same cause. | Start Docker. |
| `Container <name> does not exist.` in Logs | The service container is missing (stopped project, or a switch moved it). | Start the project. For Edge Functions, call a function once. |

## Database changes (`db push`, SQL editor)

| Symptom | Cause | Fix |
|---|---|---|
| Result note `statement N ran as supabase_admin (role postgres lacked the privilege)` | The statement hit SQLSTATE 42501. kilerstack retried it as `supabase_admin`. | No action. This is how policies on `storage` tables and similar statements pass. |
| SQLSTATE 42501 `permission denied` after the retry | Even `supabase_admin` cannot do it. | Read the error. It lists the first failure. |
| Statement skipped with a warning about `pg_cron` or `pg_net` | `create/drop/alter extension pg_cron|pg_net` is skipped on purpose. | Use the Cron screen. See [Cron jobs](/how-to/cron-jobs). |
| `db push` stops at one file | Each file is one transaction. The first failing file stops the push. Earlier files stay applied. | Fix the file and push again. Use `--dry-run` first. See [Push migrations](/how-to/push-migrations). |

## Email and sign-in

| Symptom | Cause | Fix |
|---|---|---|
| `SMTP is not configured` (422, code `smtp_missing`) | The project has no SMTP, and the server has no shared one. | Set SMTP for the project, or set `KILERSTACK_SMTP_HOST` and `KILERSTACK_SMTP_ADMIN_EMAIL` for all projects. See [SMTP and emails](/how-to/smtp-and-emails). |
| Panel banner `No SMTP server is set.` | Same cause. | Same fix. |
| `resetPasswordForEmail` answers success but no mail arrives | Without SMTP, Auth answers 200 and sends nothing. | Set SMTP. Test it with the test mail in the panel. |
| After sign-up, the user is signed in at once with no confirmation mail | A project without SMTP confirms addresses at once. | Set SMTP, then turn on email confirmation. |
| A mail link opens the Site URL, not your app | The `redirectTo` is not on the redirect list, so Auth falls back to the Site URL. | Add the URL (including deep links such as `myapp://**`) under **Auth > URL Configuration**. See [Redirect URLs](/how-to/redirect-urls). |
| The mail link points to the wrong host | The Site URL is wrong. | Set the Site URL. |
| Google or another provider answers `redirect_uri_mismatch` | The provider does not know this project's callback. | Add `<project URL>/auth/v1/callback` at the provider. See [Configure providers](/how-to/configure-providers). |
| Users cannot sign in after you rotated keys | Rotation makes a new JWT secret and ends all sessions. | Users sign in again. Update the keys in your apps. |

## Storage

| Symptom | Cause | Fix |
|---|---|---|
| 403 `new row violates row-level security policy` | No policy allows this upload or read. | Add a policy on `storage.objects`. See [Buckets and files](/how-to/buckets-and-files). |
| 403 `The JWT has no usable role claim` | The bearer token has no `role`. | Send the anon key, the service key or a user token. |
| Image transform 400 `Give a width, a height or both` | `width` or `height` is missing. | Add at least one. |
| 400 `Invalid resize: use cover, contain or fill` | Wrong `resize` value. | Use one of the three. |
| 400 `Invalid format: only origin is supported (the source format is kept)` | `format` has a value other than `origin`. | Remove it, or use `origin`. |
| 400 `Invalid <name>: use a whole number from A to B` | A size or quality is out of range. | Use a value inside the range in the message. |
| 400 `This object is not an image that can be transformed (JPEG, PNG, GIF and WebP are supported)` | The object has another type. | Use a supported image. |
| 400 `The image is damaged` | The file is not a valid image. | Upload the file again. |
| 422 `The image is too large to transform (limit 25 MiB)` or `... too many pixels ... (limit 25 megapixels)` | The source is too big. | Resize it before upload. |
| 429 `Too many image transforms at the moment, try again` | Too many transforms run at once. | Retry. Cache the result at your CDN. |
| 400 `This signed URL has no image transform: use /object/sign` | The signed URL was made without a transform. | Create the signed URL with the transform option. See [Image transforms](/how-to/image-transforms). |
| TUS 412 `Tus-Resumable must be 1.0.0` | The client sends another TUS version. | Use a TUS 1.0.0 client such as `tus-js-client`. |
| TUS 400 `Upload-Length is required` / `Upload-Defer-Length is not supported: send Upload-Length` | The client does not declare the size. | Send `Upload-Length`. |
| TUS 400 `Upload-Metadata needs bucketName and objectName` | Metadata is incomplete. | Send both keys in `Upload-Metadata`. |
| TUS 404 `Upload not found or expired` | The upload ID is old or never existed. | Start a new upload. |
| TUS 409 `Upload-Offset does not match the server: ask with HEAD` | The client and server disagree on the offset. | Send `HEAD` to get the offset, then continue from it. |
| TUS 415 `Content-Type must be application/offset+octet-stream` | Wrong content type on `PATCH`. | Set the header. |
| TUS 413 `The chunk is longer than the declared Upload-Length` | The client sent too many bytes. | Fix the chunk size. |
| TUS 403 `This upload belongs to another caller` | A different user continues the upload. | Use the same credentials for the whole upload. |

See [Buckets and files](/how-to/buckets-and-files) and [Resumable uploads](/how-to/resumable-uploads) for the normal steps.

## Edge Functions

| Symptom | Cause | Fix |
|---|---|---|
| 401 `Missing authorization header` | `verify_jwt` is on and the call has no key. | Send `Authorization: Bearer <key>` or `apikey`. |
| 401 `Invalid JWT` | The token is wrong, expired, or from another project. | Use a key of this project. |
| 404 `Requested function was not found` | The function is not deployed under this name. | `kilerstack functions list <ref>`. |
| 546 `WORKER_LIMIT` | The function passed its memory, CPU or time limit. | Raise `KILERSTACK_FN_MEMORY_MB` or `KILERSTACK_FN_TIMEOUT_MS`, or fix the function. |
| 503 `Function runtime is unavailable` | The runtime container is down or starting. | Retry. The first call after a restart can fail once with a DNS error. |
| `no function found: each function is a directory with an index.ts ...` | Wrong folder layout. | Use `<dir>/<name>/index.ts`. |
| A function cannot call its own project, calls hang | The firewall blocks Docker networks from the gateway port. | Allow `172.16.0.0/12` to the gateway port. See [Deploy to a server](/guide/deploy). |

See [Deploy an Edge Function](/how-to/deploy-functions) and [Function secrets](/how-to/function-secrets).

## Backups

| Symptom | Cause | Fix |
|---|---|---|
| `off-server backups are not set (...)` | A required bucket variable is missing. | See [Copy backups to an S3 bucket](/how-to/offsite-backups). |
| `write failed (check endpoint, bucket and keys)` | Wrong bucket settings. | Fix them, restart, run `kilerstack backup check`. |
| `backup file X is missing and has no off-server copy` | The file is gone and was never uploaded. | Restore another backup. |
| `restore into project X failed (the project was kept)` | `pg_restore` failed. | Read the error. Delete project `X` and restore again. See [Back up and restore a project](/how-to/backups). |

## Still stuck?

1. Read **Logs** for the service. See [Logs and advisors](/how-to/logs-and-advisors).
2. Read the server log: `journalctl -u kilerstack -n 100`.
3. Open an issue with the message and the steps: https://github.com/kilerstack/kilerstack/issues
