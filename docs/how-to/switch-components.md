# Switch to the builtin components

Move Auth, Realtime or Edge Functions from a container to kilerstack's own code, check the result, and move back if needed.

Read [Components and switches](/guide/components) first. It explains what each switch gains and costs.

## Before you start

- Take a backup. See [Back up and restore a project](/how-to/backups).
- Move **one** component at a time. Check it. Then move the next one.
- Auth switches per project. Realtime and Functions switch for the whole server.
- Server-wide switches are environment variables. Put them in the server's environment file (for example `/etc/kilerstack/env`) and restart kilerstack.
  Project containers keep running. Only the gateway is down for a few seconds.

| Component | Setting | Scope | Back |
|---|---|---|---|
| Auth | `KILERSTACK_AUTH=builtin`, or `project auth-mode` | default for new projects, or one project | `container` |
| Realtime | `KILERSTACK_REALTIME=builtin` | server | remove the line |
| Edge Functions | `KILERSTACK_FUNCTIONS=builtin` | server | remove the line |

An unknown value stops kilerstack at start for Auth and Realtime (`use container or builtin`).
For Functions, an unknown value logs a warning and the server uses `container`.

## Auth, one project

Users, identities, sessions and refresh tokens stay, because both modes use the same tables.
A token issued before the switch keeps working after it.

### CLI

```sh
kilerstack project auth-mode <ref> builtin      # move to builtin
kilerstack project auth-mode <ref> container    # move back
kilerstack project auth-mode <ref> default      # follow KILERSTACK_AUTH
```

### API

```sh
curl -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/auth-mode" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -d '{"mode":"builtin"}'
curl "$KILERSTACK_URL/api/admin/projects/<ref>/auth-mode" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The answer holds `mode`, `stored` (true when the project has its own mode) and `default` (the server default).

The switch of a running project is immediate. kilerstack stores the mode, removes or starts the auth container, and checks the new Auth service.
If the check fails, it restores the previous mode and returns the error.
Requests in the next 2 seconds may still use the old route.

### New projects

New projects follow `KILERSTACK_AUTH`. Set it to `builtin` and restart, or pass the mode when you create a project:

```sh
kilerstack project create myapp --auth-mode builtin
```

### Compare before and after

1. Save the settings answer and a token of a test user:

```sh
curl -s "$URL/auth/v1/settings" -H "apikey: $ANON" > before.json
curl -s -X POST "$URL/auth/v1/token?grant_type=password" -H "apikey: $ANON" -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"..."}' > session.json
```

2. Switch the project.
3. Compare:

```sh
curl -s "$URL/auth/v1/settings" -H "apikey: $ANON" | diff - before.json && echo "settings equal"
curl -s "$URL/auth/v1/user" -H "apikey: $ANON" -H "Authorization: Bearer <access_token from session.json>"
```

The settings are equal and the old token still answers with the user.
4. Sign in, sign in with a wrong password (`invalid_credentials`), sign up a new test user, and delete the test users.
5. Check **Logs > Auth** in the panel. See [Logs and advisors](/how-to/logs-and-advisors).

To see the settings Auth runs with: `GET /api/admin/projects/{ref}/auth-env` (secrets and the database URL are blank).

## Realtime, server-wide

1. Write down what works today. Open a channel from a test client for each project and note the status (`SUBSCRIBED`) and a broadcast.
2. Add `KILERSTACK_REALTIME=builtin` to the environment file.
3. Restart: `systemctl restart kilerstack`.
4. Repeat the test. The channel states match. If you use `postgres_changes`, insert a row and check that the event arrives.
5. Check that no replication slot stays behind: `select slot_name, active from pg_replication_slots;` as the admin role.

At start, kilerstack stops the Realtime container once. The container stays and starts again in `container` mode.
The projects keep their data: the builtin server uses the same `realtime` schema.
Not implemented in builtin mode: the long-poll transport (`realtime-js` uses WebSocket only).

## Edge Functions, server-wide

1. Record the answers of your functions: status, content type and JSON fields for each call you rely on (with and without a key).
2. Make the functions image available on the server. The image is `ghcr.io/kilerstack/functions:0.1.0`.
   If it is private, load it by hand. See [Update and roll back](/how-to/update-and-rollback).
   You can also set `KILERSTACK_FUNCTIONS_IMAGE` to another image.
3. Add `KILERSTACK_FUNCTIONS=builtin` to the environment file.
4. Restart: `systemctl restart kilerstack`. kilerstack recreates the functions container.
5. Repeat every call and compare. Test a function that calls `supabase-js` back into its own project.
6. Check **Edge Functions > Logs**. Look for `[fnd]` lines and crashes.

Differences to know: the memory limit is per process, `Supabase.ai` is not available, and old `serve()` imports from `std/http` get a stand-in.
See [Deploy an Edge Function](/how-to/deploy-functions).

## Roll back

| Component | Roll back |
|---|---|
| Auth, one project | `kilerstack project auth-mode <ref> container`. Users and sessions stay. |
| Realtime | Remove `KILERSTACK_REALTIME=builtin`. Restart kilerstack. The container starts again. |
| Edge Functions | Remove `KILERSTACK_FUNCTIONS=builtin`. Restart kilerstack. The old runtime container comes back. |

Keep a copy of the environment file before you change it: `cp /etc/kilerstack/env /etc/kilerstack/env.before`.

## Check it worked

- `kilerstack project list` shows the project as running.
- The panel **Home** shows the services healthy. `GET /api/admin/projects/{ref}/health` lists the containers. A builtin Auth shows as `running` without a container.
- `docker ps` no longer lists the container you replaced.
- Memory drops (see `GET /api/admin/stats/ram`).

## If it fails

| Message | Cause and fix |
|---|---|
| `auth mode "X": use builtin, container or default` | Fix the mode name. |
| `auth mode builtin is not available in this build` | This binary has no builtin Auth. Update kilerstack. |
| `... (the previous mode was restored)` | The check of the new Auth failed. Read the error before you try again. |
| `KILERSTACK_AUTH "X": use container or builtin` | Fix the value. kilerstack does not start. |
| `KILERSTACK_REALTIME "X": use container or builtin` | Same. |
| `the functions image ... is not available: build it with scripts/build-functions-image.sh or set KILERSTACK_FUNCTIONS_IMAGE (or use KILERSTACK_FUNCTIONS=container)` | The server cannot pull the image. Load it by hand, or switch back. |
| A function answers 500 in builtin mode only | Read **Edge Functions > Logs**. Old `serve()` imports are handled. Other Deno 1 only APIs are not. |

See also: [Components and switches](/guide/components), [Troubleshooting](/how-to/troubleshooting).
