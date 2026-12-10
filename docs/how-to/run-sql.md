# Run SQL

Run SQL on a project database, test row level security (RLS), and stop a query that runs too long.

## Before you start

- You need a running project. See [Create a project](/how-to/create-project).
- The panel runs your SQL as one of four roles: `postgres`, `service_role`, `authenticated` or `anon`.
- Run as `anon`, `authenticated` and `service_role` tests RLS. It is not a security boundary. The panel admin owns the server.

## Panel

1. Open **SQL Editor**.
2. Type your SQL. Press **Run** or `Ctrl Enter` (`Cmd Enter` on a Mac).
3. Pick the role in **Run as**.
4. Pick the number of rows in **Row limit**. The default is 1000. **No limit** keeps at most 50000 rows.

Every script runs in one transaction. If one statement fails, the panel rolls back the whole script.
Some statements cannot run in a transaction: `VACUUM`, `CREATE INDEX CONCURRENTLY`, `COMMIT`, `ALTER SYSTEM`.
A script with such a statement runs one statement at a time. The panel cannot roll it back then.

### Run as a user

1. Select **authenticated** in **Run as**.
2. Select **As user** and search for a user. Leave it empty to run as `authenticated` with no user: `auth.uid()` returns `null`.

The editor sets the JWT claims for that user. `auth.uid()` returns the user id. Use this to test your policies.
See [Tables and RLS](/how-to/tables-and-rls).

### Dry run

Press **Roll back after run** in the run menu. Nothing is saved. The result shows a **Rolled back** badge.

### Risky statements

The panel asks before it runs these statements:

- `DROP ...`, `ALTER TABLE ... DROP COLUMN` and `DROP CONSTRAINT`
- `TRUNCATE`
- `DELETE` and `UPDATE` without a filter, or with `WHERE true`
- `DO` blocks and data-changing `WITH` queries

The dialog has three buttons: **Cancel**, **Run and roll back** and **Run anyway**.
Select **Do not ask again this session** to stop the question until you close the browser.
The check reads text. It can miss odd forms.

### Permission errors

If `postgres` lacks a right, the panel shows **Run as supabase_admin**. Press it only if you accept that `supabase_admin` ignores RLS.
The panel refuses `supabase_admin` for statements that reach the operating system, server files, other sessions or the server config.
Examples: `COPY ... PROGRAM`, `pg_read_file`, `ALTER SYSTEM`, `CREATE EXTENSION`.

### Tabs, saved queries and history

- **New query** opens a tab. The left list holds your saved queries and favorites.
- Press `Ctrl S` (`Cmd S`) to save a query. Use the menu to rename, duplicate, favorite, delete or download it as `.sql`.
- Press `Alt Shift F` to prettify the SQL.
- Press `Ctrl /` to comment a line. Press `Ctrl ]` and `Ctrl [` to indent and outdent.
- The history list keeps your last 50 runs for each project.
- **Templates** and **Examples** in the sidebar insert ready SQL and example schemas.

### Results

Use **Copy** to copy the result as CSV, JSON or Markdown. Use **Download** for a file. A script with several statements shows one chip for each statement.
If the error has a position, press **Go to line N**. The panel reloads the PostgREST schema cache after DDL and shows **Schema cache reloaded**.

### Stop a query

Press **Cancel query** while the query runs. The query stops and the session stays open.

To see all running queries, open **SQL Editor > Running queries**.
The page shows connections, active and blocked queries, the longest query and the top blocker.
Open a session to cancel the query or terminate the session.
Terminate closes the connection. An open transaction in it rolls back, and the application must reconnect.

Each statement has a time limit of 30 seconds. A transaction that stays idle for 60 seconds closes.

## API

The panel uses the admin API. You can call it with an [admin token](/how-to/admin-tokens).

```sh
curl -s -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/sql/exec" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"sql":"select count(*) from public.todos","role":"authenticated","user_id":"<user uuid>","limit":100}'
```

Request fields:

| Field | Meaning |
|---|---|
| `sql` | Required. One or more statements. |
| `role` | `postgres` (default), `service_role`, `authenticated` or `anon`. |
| `user_id` | A UUID. Allowed only with `role: "authenticated"`. A UUID with no user row still works. |
| `limit` | Rows to keep for each statement. `0` means 1000. A negative number means 50000. The maximum is 50000. |
| `rollback` | `true` runs the script in a transaction and rolls it back. |
| `run_id` | Your own id. Use it to cancel the run. |
| `elevate` | `true` allows a retry as `supabase_admin` after a permission error. |

The answer has `ok`, `ms`, `role`, `warnings`, `rolled_back`, `atomic`, `committed`, `schema_reloaded` and a `statements` list.
Each statement has `sql`, `tag`, `columns`, `rows` (all values are text), `total`, `truncated` and `error`.
The API does not ask for confirmation of risky statements. The panel does.

Other calls:

| Call | Use |
|---|---|
| `POST /api/admin/projects/{ref}/sql/cancel` with `{"run_id":"..."}` | Cancel the run with this `run_id`. |
| `GET /api/admin/projects/{ref}/sql/history` | Last 50 runs. |
| `GET /api/admin/projects/{ref}/sql/activity` | Sessions and counters. |
| `POST /api/admin/projects/{ref}/sql/activity/cancel` with `{"pid":123,"terminate":false}` | Cancel a query. Set `terminate` to `true` to close the session. |
| `GET`, `POST /api/admin/projects/{ref}/sql/snippets` | List and create saved queries (`name`, `sql`, `favorite`). |
| `GET`, `PUT`, `DELETE /api/admin/projects/{ref}/sql/snippets/{id}` | Read, change and delete one saved query. |

## Connect with psql

The panel shows the connection string under **Connect > Direct**. Postgres listens on `127.0.0.1` only.

```sh
psql "postgresql://supabase_admin:[YOUR-DB-PASSWORD]@127.0.0.1:<postgres port>/<database>"
```

- The Postgres port is the second port of the instance range. With the default range `8000-8999` it is `8001`.
- The database name is shown in the Connect sheet.
- The password is in `<data dir>/.db_password` (or the value of `KILERSTACK_DB_PASSWORD`).
- On a remote server, open an SSH tunnel: `ssh -N -L <port>:127.0.0.1:<port> user@your-server`.

## Check it worked

1. Run `select current_user, auth.uid()` as `authenticated` with a chosen user. `auth.uid()` returns that user id.
2. Run `create table public.t(id int)` and then `select * from public.t`. The first result says **Schema cache reloaded**.
3. Run a dry run with `rollback: true`. Query the table again. The change is not there.

## If it fails

- **`sql is empty`**: the request has no SQL. Send a non-empty `sql` field.
- **`role must be one of postgres, service_role, authenticated, anon`**: use one of the four roles.
- **`user id must be a UUID`**: `user_id` needs a UUID and `role` must be `authenticated`.
- **`This statement changed the role ...`**: your script uses `set_config('role', ...)` or `SET "role"`. Run as `postgres` or remove the statement. `SET ROLE`, `RESET ROLE` and `SET SESSION AUTHORIZATION` are refused before the script starts.
- **`permission denied` (42501) as `postgres`**: the panel offers **Run as supabase_admin**. In the API, send `elevate: true`.
- **`canceling statement due to statement timeout`**: the query ran longer than 30 seconds. Make it faster or split it. For long jobs, use [`db push`](/how-to/push-migrations) or `psql`.
- **`project is still being created`** (409): wait until the project is ready.
- **`project database is not reachable`** (503): the project is stopped. Start it first.
- **The result shows "The result expired"**: run the query again.
- **`create extension pg_cron` or `pg_net` is skipped**: kilerstack provides these. See [Cron jobs](/how-to/cron-jobs).
