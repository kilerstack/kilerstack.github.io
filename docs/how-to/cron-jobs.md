# Cron jobs

Run SQL on a schedule inside a project database. Optionally call an HTTP endpoint from a job.

kilerstack cannot install the `pg_cron` extension in a project database. It ships a replacement instead.
Every project has a `cron` schema with the `pg_cron` 1.6 tables and functions. kilerstack runs the jobs itself.

## Before you start

- You need a running project. See [Create a project](/how-to/create-project). Jobs run only while the project runs.
- The cron schema is in the project template. If the panel shows "Cron shim is not installed in this database", press **Install** in the banner.
- Write the schedule in UTC.

## How the replacement differs from pg_cron

| Topic | kilerstack |
|---|---|
| Role | Jobs always run as `postgres`. |
| Time zone | UTC. |
| Database | The project database only. |
| Overlap | A job that still runs when it is due again is skipped. |
| Missed runs | kilerstack does not replay a run that it missed while it was down. |
| Time limit | A job may run 5 minutes. Set `KILERSTACK_CRON_JOB_TIMEOUT` (a Go duration, at least `1s`) to change it. |
| Parallel jobs | At most 8 jobs run at once for each project. |
| Run history | kilerstack keeps `cron.job_run_details` rows for 7 days. |
| Extension | `create extension pg_cron` is skipped with a warning. See [Push migrations](/how-to/push-migrations). |

## SQL

The panel shows jobs, runs and HTTP requests. You create and change jobs with SQL.

### Schedule formats

- Five fields: `minute hour day-of-month month day-of-week`. Example: `0 6 * * *` runs every day at 06:00 UTC.
- Each field takes `*`, numbers, ranges (`1-5`), lists (`1,15`) and steps (`*/10`, `0-30/5`).
- Month and weekday take three-letter English names (`jan`, `mon`). Weekday `7` means Sunday.
- `$` in the day-of-month field means the last day of the month.
- Interval: `N seconds`, where N is from 1 to 59. Example: `30 seconds`.

### Create a job

1. Open **Database > Cron jobs** and press **New job (SQL)**. The SQL Editor opens with an example. You can also open the SQL Editor yourself.
2. Run:

   ```sql
   select cron.schedule('daily-cleanup', '0 3 * * *', $$ delete from public.sessions where created_at < now() - interval '30 days' $$);
   ```

   The call returns the job id. A second call with the same name replaces the schedule and the command of that job and sets it active again.

3. Run `cron.schedule('0 3 * * *', $$ ... $$)` (two arguments) to create a job without a name.

### Change or remove a job

```sql
select cron.alter_job(1, schedule => '*/5 * * * *');       -- change schedule
select cron.alter_job(1, command => $$ select 1 $$);        -- change command
select cron.alter_job(1, active => false);                  -- pause
select cron.unschedule('daily-cleanup');                    -- remove by name
select cron.unschedule(1);                                  -- remove by id
```

`cron.alter_job` changes `schedule`, `command` and `active`. It accepts `database` and `username` only for the project database and `postgres`; it does not change them.
`cron.schedule_in_database` also exists. It accepts only the project database and `postgres`.

### Call an HTTP endpoint from a job

kilerstack ships a replacement for `pg_net` in schema `net`. The functions queue a request. A worker sends it.

```sql
select cron.schedule('ping', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://example.com/hook',
    body := '{"source":"cron"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 5000
  )
$$);
```

- `net.http_get(url, params, headers, timeout_milliseconds)`, `net.http_post(url, body, params, headers, timeout_milliseconds)` and `net.http_delete(url, params, headers, timeout_milliseconds)` return a request id.
- The default timeout is 5000 ms.
- The worker refuses addresses in private networks, loopback, link-local (cloud metadata) and other reserved ranges. The default allow list is empty.
  An operator can allow a host with `KILERSTACK_NET_ALLOW` (comma-separated `host:port`).
- The worker keeps at most 1 MiB of a response body. Set `KILERSTACK_NET_MAX_RESPONSE` (bytes) to change it.

## Panel

1. Open **Database > Cron jobs**.
2. The **Jobs** tab lists each job: **Schedule**, **Command**, **Last run**, **Next run** and **Active**. Press the **on** or **off** button of a job to pause or resume it.
3. Open a job to see the last 50 runs: **Started**, **Duration**, **Status** (`succeeded` or `failed`) and **Message**.
4. Open the **HTTP requests** tab to see requests that `net.http_*` sent. Use **All** or **Failed**. The list refreshes every 10 seconds. The page shows how many requests wait in the queue.

## API

All calls need an [admin token](/how-to/admin-tokens).

| Call | Use |
|---|---|
| `GET /api/admin/projects/{ref}/cron/jobs` | Jobs with `next_run` and `last_run`. |
| `PUT /api/admin/projects/{ref}/cron/jobs/{id}` with `{"active":false}` | Pause or resume a job. |
| `GET /api/admin/projects/{ref}/cron/runs?job_id=1&status=failed&limit=50` | Runs. `status` is `starting`, `running`, `succeeded` or `failed`. `limit` is 500 at most. |
| `GET /api/admin/projects/{ref}/net/requests?status=error&limit=50` | HTTP requests. `status` is `all`, `ok` or `error`. `limit` is 500 at most. |

## Check it worked

1. Create a job that runs often:

   ```sql
   select cron.schedule('tick', '10 seconds', $$ insert into public.ticks default values $$);
   ```

2. Wait 30 seconds. Open the job. The runs list has `succeeded` rows. Next run shows a time.
3. Remove the test job: `select cron.unschedule('tick');`

## If it fails

- **`invalid schedule: ...`**: use five cron fields or `[1-59] seconds`.
- **`command can not be NULL or empty`**: pass a command.
- **`kilerstack runs cron jobs in the project database only`** or **`... as the postgres role only`**: remove the `database` or `username` argument.
- **`could not find valid entry for job ...`**: the job id or name does not exist.
- **A job never runs**: check that the project runs, the job is **Active**, and the **Next run** column has a time. A job with a wrong schedule has no next run.
- **A run has status `failed`**: read **Message**. The command ran as `postgres` and hit this error.
- **A job takes too long**: kilerstack stops it after the time limit. Split the work, or raise `KILERSTACK_CRON_JOB_TIMEOUT`.
- **A run is missing after a restart**: kilerstack does not make up missed starts.
- **`create extension pg_cron` produces a warning**: this is expected. The statement is skipped.
- **An HTTP request shows an error "destination address is not allowed"**: the host resolves to a private or reserved address. Ask the operator to set `KILERSTACK_NET_ALLOW`.
