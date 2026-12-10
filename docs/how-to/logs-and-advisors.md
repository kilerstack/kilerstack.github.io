# Read logs, health and advisors

Find out what your server and projects do, and check your database for security and speed problems.

## Before you start

- Open a project in the panel. Logs and Advisors belong to a project.
- For the API, you need an admin token. See [Admin tokens](/how-to/admin-tokens).
- kilerstack hides passwords, password hashes and `user:password@host` credentials in every log line before it leaves the server.

## Panel: Logs

Open **Logs** and pick a service.

| Service | What it logs |
|---|---|
| Postgres | The database cluster. With a project open, only lines of that project show. |
| Auth | GoTrue of the project (container or builtin mode). |
| PostgREST | The REST API of the project. |
| Realtime | The Realtime server. |
| Edge Functions | The shared functions runtime. Lines of all projects are mixed. |
| Gateway (kilerstack) | The kilerstack process. With a project open, lines that name another project drop out. |

1. Choose a time range: 5 minutes up to 7 days. You can also type a free range like `2h` or `90m`. The format is a number and one of `s`, `m`, `h`, `d`.
2. Filter by severity (error, warn, info, debug) with the severity filter.
3. Type text in the search box. It matches the raw line, not case sensitive.
4. Read the volume chart. Red bars hold errors, yellow bars warnings.
5. Click a line for its detail. Click **Download** to save the lines on screen.
6. Click **Follow** to poll for new lines every few seconds. The button then reads **Live**.

The severity of a line comes from its format (Postgres levels, `level=` fields, JSON `level`, Elixir `[error]`, or an HTTP status of 400 and up). A line without a level counts as info.

A request reads at most 6000 lines of one container log. A long range on a busy service may show only the newest lines.

## API: logs

```sh
curl -H "Authorization: Bearer $KILERSTACK_TOKEN" \
  "$KILERSTACK_URL/api/admin/logs/entries?service=rest&ref=<ref>&since=1h&level=error,warn&q=timeout&limit=200"
```

| Parameter | Meaning |
|---|---|
| `service` | `db` (default), `auth`, `rest`, `functions`, `realtime`, `kilerstack`. |
| `ref` | Project ref. Needed for `auth` and `rest`. Scopes `db` and `kilerstack`. |
| `since` | `30m`, `2h`, `7d` or an RFC 3339 time. Default `1h`. |
| `until` | RFC 3339 time. Default now. |
| `level` | Comma list: `error`, `warn`, `info`, `debug`. |
| `q` | Text filter. |
| `limit` | Default 200, max 2000. |

The answer holds `entries` (newest first), `total`, `buckets` (48 slices with counts per level), `from` and `to`.

The older plain-line route is still there:

```sh
curl -H "Authorization: Bearer $KILERSTACK_TOKEN" \
  "$KILERSTACK_URL/api/admin/logs?service=db&tail=200&q=ERROR"
```

## Health and numbers

| Where | What you see |
|---|---|
| Panel **Home** | Project status, URL, last backup, requests and errors per service. |
| Panel **Settings > Infrastructure** | Containers with CPU and memory, disk, connections. |
| Panel **Settings** (instance) | Versions, admin tokens, orphan backups. |

| API route | What |
|---|---|
| `GET /healthz` | No token. Answers 200 when kilerstack is up. |
| `GET /api/admin/projects/{ref}/health` | Status, containers of the project (auth, rest) with memory, database size, connections, replication slot. |
| `GET /api/admin/projects/{ref}/gateway-stats?minutes=60` | Requests, warnings and errors per service. In memory, so a restart resets it. |
| `GET /api/admin/stats` | Database sizes, connections, container states. |
| `GET /api/admin/stats/ram` | Memory per project container. Takes about a second. |
| `GET /api/admin/resources` | CPU, memory, disk and connections of the instance. Takes about a second. |
| `GET /api/admin/instance` | Version, images, disk space, URLs. |

Memory numbers come from `docker stats`. The builtin Auth and Realtime run inside the kilerstack process, so they have no container row.

## Panel: Advisors

Open **Advisors**. It has three pages.

### Security Advisor and Performance Advisor

Each page runs SQL rules against the project database. The rules only read the catalog. They change nothing.

1. Pick a tab: **Errors**, **Warnings** or **Info**. Each tab shows a count.
2. Filter by rule with the rule menu.
3. Click a row. The side panel shows the entity, the issue, what the rule looks for, and how to fix it.
4. When a fix is known, the panel shows the SQL. Click **Open in the SQL editor** to run it. Read it first.
5. After you change the database, click **Rerun linter**.
6. Use **Export** to copy or download the findings as Markdown, JSON or CSV.

| Security rule | Level |
|---|---|
| RLS Disabled in Public | error |
| Security Definer View | error |
| RLS Enabled, No Policy | info |
| Public Can Execute SECURITY DEFINER Function | warn |
| Function Search Path Mutable | warn |
| RLS Policy Always True | warn |
| Extension in Public | warn |
| Public Can Create in Schema | warn |
| Login Role Bypasses RLS | warn |

| Performance rule | Level |
|---|---|
| Duplicate Index | warn |
| Dead Rows Need Vacuum | warn |
| Auth RLS Initialization Plan | warn |
| Multiple Permissive Policies | warn |
| Unindexed Foreign Keys | info |
| Unused Index | info |
| No Primary Key | info |
| Sequential Scans on a Large Table | info |

Fix every **error** first. See [Tables and RLS](/how-to/tables-and-rls).

### Query Performance

This page reads `pg_stat_statements` (statements by total time, calls and mean time).

1. If the page says `pg_stat_statements is not enabled`, click **Enable pg_stat_statements**. It adds a small cost to every query.
   If the page says `pg_stat_statements is not available`, the Postgres image does not ship the extension.
2. Sort and search the list.
3. Click **Reset report** to clear the statistics. The reset covers **every statement of the whole Postgres instance**, not only this project. The numbers start from zero.

### Advisors API

```sh
GET  /api/admin/projects/{ref}/advisors?kind=security|performance
GET  /api/admin/projects/{ref}/advisors/query-stats?order=&q=&limit=
POST /api/admin/projects/{ref}/advisors/query-stats/enable
POST /api/admin/projects/{ref}/advisors/query-stats/reset
```

## Check it worked

- Logs: the chart and the list show lines for your range. Make a request to your project, then click **Follow**. The line shows up.
- Advisors: the page says `Checked <time> ago`. Rerun after a change and the count moves.

## If it fails

| Message | Cause and fix |
|---|---|
| `service must be auth, rest, db, functions, realtime or kilerstack` (400) | Fix the `service` value. |
| `until must be later than since` (400) | Fix the time range. |
| `project not found` (404) | The `ref` is wrong. |
| `Container <name> does not exist.` (404) | The service container is missing. Start the project. Edge Functions start with the first deploy or call. |
| `docker is not reachable: ...` (503) | Docker is down. Start it. |
| `docker logs failed: ...` (503) | Read the message. The container may have just stopped. |
| Advisors: `One check could not run.` | One rule failed (for example a missing right). The other rules ran. Read the message. |
| `Could not enable pg_stat_statements: ...` | The extension cannot load. Read the message. |

See also: [Troubleshooting](/how-to/troubleshooting), [Functions](/how-to/deploy-functions).
