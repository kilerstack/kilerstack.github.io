# Admin API

Call kilerstack from scripts: manage projects, run SQL, deploy functions, take backups.

The panel and the CLI use this API. Everything they do, you can do with `curl`.

## Before you start

- Create an admin token. See [Admin tokens](/how-to/admin-tokens).
- Set two variables for the examples on this page:

```sh
export KILERSTACK_URL=https://base.example.com
export KILERSTACK_TOKEN=gbt_...
H="Authorization: Bearer $KILERSTACK_TOKEN"
```

- The base path is `/api/admin`. The API is JSON in and JSON out. A request body can have up to 1 MB. Exceptions are noted below.
- Errors have the shape `{"message": "..."}` with an HTTP status of 400 or higher.
- Every answer has `Cache-Control: no-store`.

## Authentication

There are two ways.

| Way | How | CSRF |
|---|---|---|
| Admin token | `Authorization: Bearer gbt_...` | Not needed. |
| Session cookie | `POST /api/admin/login` with `{"password": "..."}`. The answer has `csrf_token` and sets an HttpOnly cookie. The session lasts 12 hours. | Needed for `POST`, `PUT`, `PATCH` and `DELETE`: send `X-CSRF-Token`. A wrong `Origin` header gives `403`. |

`POST /api/admin/login` is the only open route. After 5 wrong passwords from one address, login locks for 15 minutes (`429` with `retry_after`).
Sessions live in memory. A kilerstack restart ends them.

Use a token in scripts. Use a session only in a browser.

```sh
curl "$KILERSTACK_URL/api/admin/session" -H "$H"        # {"authenticated":true,"kind":"token",...}
curl "$KILERSTACK_URL/api/admin/info" -H "$H"           # version, instance, url_mode, base_domain, public_url
curl -X POST "$KILERSTACK_URL/api/admin/logout" -H "$H" # ends a session cookie; 204
```

Status codes you meet often: `401` (no or wrong credentials), `403` (CSRF or Origin), `404` (unknown project), `409` (conflict, for example a ref in use).

## Projects

| Method and path | Body or query | Answer |
|---|---|---|
| `GET /projects` | | `{"projects":[...]}`. No keys. A failed creation shows with status `error`. |
| `POST /projects` | `name`, `ref`, `jwt_secret`, `confirm_email`, `site_url`, `redirect_urls`, `auth_mode`; `?wait=true` | `202` (creating) or `201` with `wait`. |
| `GET /projects/{ref}` | | Project, with `containers.auth` and `containers.rest`. |
| `PATCH /projects/{ref}` | `{"name": "..."}` | Rename. |
| `DELETE /projects/{ref}` | `?confirm=<name or ref>` | `204`. Removes all data. |
| `GET /projects/{ref}/keys` | `?secret=true` | `url`, `anon_key`, `service_role_key`, and `jwt_secret` with `secret`. |
| `POST /projects/{ref}/rotate-keys` | | New keys. Ends all sessions. |
| `POST /projects/{ref}/start` | | `204` |
| `POST /projects/{ref}/stop` | | `204` |
| `GET /projects/{ref}/logs` | `?service=auth\|rest&tail=1..2000` | `{"service","logs"}` |
| `GET /projects/{ref}/env/{scope}` | scope: `auth`, `rest`, `functions` | `{"env":[{key,value,secret}]}`. Secret values come back empty. |
| `PUT /projects/{ref}/env/{scope}` | `{"set":{"KEY":"v"},"delete":["KEY"]}` | `204`. The container restarts once. |
| `GET /projects/{ref}/auth-mode` | | `{ref, mode, stored, default}` |
| `PUT /projects/{ref}/auth-mode` | `{"mode":"builtin\|container\|default"}` | Same shape. |
| `GET /projects/{ref}/auth-env` | | The `GOTRUE_*` settings. Secrets are blank. |

Paths in tables are relative to `/api/admin`.

```sh
curl "$KILERSTACK_URL/api/admin/projects" -H "$H"
curl -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/env/auth" -H "$H" -H 'Content-Type: application/json' \
  -d '{"set":{"GOTRUE_SMTP_HOST":"smtp.example.com","GOTRUE_SMTP_PORT":"587"}}'
```

`PUT .../env/...` refuses keys that kilerstack manages (`400`, for example `GOTRUE_JWT_SECRET`). An empty value is an error: use `delete`.
If the container does not start with the new values, kilerstack restores the old ones.

See [Create a project](/how-to/create-project), [Keys and URLs](/how-to/keys-and-urls) and [Start, stop and delete a project](/how-to/start-stop-delete-project).

## Tokens

| Method and path | Body | Answer |
|---|---|---|
| `GET /tokens` | | `{"tokens":[{id,name,created_at,last_used_at}]}` |
| `POST /tokens` | `{"name":"ci"}` | `201` with `token` (shown once). |
| `DELETE /tokens/{id}` | | `204` |

## Database

| Method and path | Body or query |
|---|---|
| `POST /projects/{ref}/sql/exec` | `{sql, role, user_id, limit, run_id, rollback, elevate}`. `role` is `postgres` (default), `service_role`, `authenticated` or `anon`. `user_id` works with `authenticated`. `rollback: true` is a dry run. |
| `GET /projects/{ref}/sql/activity` and `POST .../sql/activity/cancel` | Running queries; cancel one. |
| `POST /projects/{ref}/db/push` | `{"files":[{"name":"20240101000000_init.sql","sql":"..."}],"dry_run":false}`. Up to 64 MB. |
| `GET /projects/{ref}/db/migrations` | Applied versions. |
| `POST /projects/{ref}/db/import` | `{"source_url":"postgres://...","dry_run":true,"clean":false}` |
| `GET /projects/{ref}/db/vault` | Names and dates of Vault secrets. It never returns a value. `{"installed": false}` when the extension is off. |

```sh
curl -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/sql/exec" -H "$H" -H 'Content-Type: application/json' \
  -d '{"sql":"select now()","role":"postgres"}'
```

The CLI wraps `db push`, `db migrations` and `db import`. See [Run SQL](/how-to/run-sql), [Push migrations](/how-to/push-migrations) and [Import from Supabase](/how-to/import-from-supabase).

The panel also uses many catalog routes under `/projects/{ref}/db/...` (tables, columns, functions, triggers, policies, extensions, publications), `/projects/{ref}/advisors`, and `/projects/{ref}/sql/...` (history, snippets). They are for the panel. They are not documented here and can change.

## Auth users

| Method and path | Body or query |
|---|---|
| `GET /projects/{ref}/auth/users` | `?q=&page=&per_page=` |
| `GET /projects/{ref}/auth/users/{id}` | |
| `POST /projects/{ref}/auth/users` | `{email, password}`. The address is confirmed. |
| `POST /projects/{ref}/auth/invite` | `{email}` |
| `DELETE /projects/{ref}/auth/users/{id}` | |
| `POST /projects/{ref}/auth/users/{id}/signout` | |
| `POST /projects/{ref}/auth/smtp/test` | `{to}` |

```sh
curl -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/auth/users" -H "$H" -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"a-long-password"}'
```

See [Manage users](/how-to/manage-users).

## Storage

Bucket routes run as `service_role`. Row level security does not apply.

| Method and path | Body or query |
|---|---|
| `GET /projects/{ref}/storage/buckets` | |
| `POST /projects/{ref}/storage/buckets` | `{id, name, public, file_size_limit, allowed_mime_types}` |
| `PUT /projects/{ref}/storage/buckets/{bucket}` | `{public, file_size_limit, allowed_mime_types}` |
| `DELETE /projects/{ref}/storage/buckets/{bucket}` | |
| `POST /projects/{ref}/storage/buckets/{bucket}/empty` | |
| `GET /projects/{ref}/storage/buckets/{bucket}/objects` | `?prefix=&limit=&offset=&search=&sort=&order=` |
| `POST /projects/{ref}/storage/buckets/{bucket}/objects` | `?path=&upsert=`. The body is the raw file. Set `Content-Type`. |
| `GET /projects/{ref}/storage/buckets/{bucket}/object` | `?path=&download=1` |
| `DELETE /projects/{ref}/storage/buckets/{bucket}/object` | `?path=` |

See [Buckets and files](/how-to/buckets-and-files).

## Edge Functions

| Method and path | Body or query |
|---|---|
| `GET /projects/{ref}/functions` | |
| `POST /projects/{ref}/functions` | The body is a `tar.gz` of the `supabase/functions` tree. `?only=a,b&no_verify_jwt=a,b&prune=true`. |
| `PATCH /projects/{ref}/functions/{slug}` | `{"verify_jwt": false}` |
| `DELETE /projects/{ref}/functions/{slug}` | |
| `GET /projects/{ref}/functions/secrets` | Names only. |
| `PUT /projects/{ref}/functions/secrets` | `{"set":{"NAME":"value"},"delete":["NAME"]}` |
| `GET /projects/{ref}/functions/logs` | `?tail=200` |
| `POST /projects/{ref}/functions/{slug}/invoke` | `{method, path, query, headers, body, auth, user_id}` |
| `GET /projects/{ref}/functions/{slug}/metrics` | `?range=15m\|1h\|3h\|1d` |
| `GET /projects/{ref}/functions/{slug}/files`, `.../file?path=`, `.../download?format=tar.gz\|zip` | Source of a function. |

The CLI wraps deploy: `kilerstack functions deploy`. See [Deploy functions](/how-to/deploy-functions) and [Function secrets](/how-to/function-secrets).

## Backups

| Method and path | Body or query |
|---|---|
| `GET /backups` | `?ref=` |
| `GET /projects/{ref}/backups` | |
| `POST /projects/{ref}/backups` | Back up now. |
| `POST /backups/run-all` | Run the nightly job now. |
| `GET /backups/{id}/download` | `?part=storage` for the files part. |
| `DELETE /backups/{id}` | |
| `POST /backups/{id}/restore` | `{name, ref, jwt_secret}`. Creates a new project. |
| `POST /backups/check` | Tests the off-server bucket. The answer has `ok`, `enabled` and `message`. |

See [Backups](/how-to/backups) and [Off-server backups](/how-to/offsite-backups).

## Realtime and cron

| Method and path | Body |
|---|---|
| `GET /realtime` | Realtime status of the instance. Fields: not documented. |
| `GET /projects/{ref}/realtime/settings` | |
| `PUT /projects/{ref}/realtime/settings` | `{"max_concurrent_users":200,...}`. `null` removes an override. Keys: `max_concurrent_users`, `max_events_per_second`, `max_joins_per_second`, `max_channels_per_client`, `private_only`, `presence_enabled`. |
| `POST /projects/{ref}/realtime/token` | `{role, user_id}`. Returns keys for the panel inspector. |
| `GET /projects/{ref}/cron/jobs` | |
| `PUT /projects/{ref}/cron/jobs/{id}` | `{"active": true}` |
| `GET /projects/{ref}/cron/runs` | |
| `GET /projects/{ref}/net/requests` | Requests of the `pg_net` shim. Body and query: not documented. |

See [Realtime](/how-to/realtime) and [Cron jobs](/how-to/cron-jobs).

## Monitoring

| Method and path | Answer |
|---|---|
| `GET /stats` | Database sizes, connections, container states. |
| `GET /stats/ram` | Memory per container. Takes about a second. |
| `GET /resources` | CPU, memory, disk and connections of the instance. |
| `GET /instance` | Version, images, disk space, URLs. |
| `GET /projects/{ref}/health` | Containers, database size, connections, replication slot lag. |
| `GET /projects/{ref}/gateway-stats` | `?minutes=60`. Requests, warnings and errors per service. |
| `GET /logs` | `?service=auth\|rest\|db\|functions\|realtime\|kilerstack&ref=&tail=&q=` |
| `GET /logs/entries` | `?service=...&ref=`. Structured entries. |

See [Logs and advisors](/how-to/logs-and-advisors).

```sh
curl "$KILERSTACK_URL/api/admin/logs?service=kilerstack&tail=50" -H "$H"
```

## Check it worked

```sh
curl -s "$KILERSTACK_URL/api/admin/info" -H "$H"
```

You get JSON with `version` and `principal`.

## If it fails

| Answer | Cause and fix |
|---|---|
| `401 invalid admin token` | Check the token. See [Admin tokens](/how-to/admin-tokens). |
| `401 not logged in` / `session expired` | A cookie request has no session. Log in again, or use a token. |
| `403 missing or wrong X-CSRF-Token` | Send the `csrf_token` of the login answer in `X-CSRF-Token`. |
| `403 cross-origin request refused` | The `Origin` header does not match the host. |
| `429 too many attempts` | Wait for `retry_after` seconds. |
| `400 invalid JSON body: ...` | Fix the body. An empty body is an error on routes that read JSON. |
| `404 project not found` | Check the ref. |
| `409 project is still being created` | Storage routes only. Wait until the project runs. |
