# Import a database from Supabase cloud

Copy the schema, data and users of a Supabase cloud project into a kilerstack project.

This page is the task list for `db import`. For the whole move (keys, functions, SMTP, providers), read [Move from Supabase cloud](/guide/migrate).

## Before you start

- Get the **JWT secret** of the cloud project (Settings > API). With it, users keep their sessions after the move.
- Get the **database connection string** of the cloud project (Settings > Database).
- Create the target project with the cloud JWT secret:

  ```sh
  kilerstack project create myapp --jwt-secret "$CLOUD_JWT_SECRET"
  ```

  See [Create a project](/how-to/create-project).
- Set the CLI variables. See [Admin tokens](/how-to/admin-tokens).

  ```sh
  export KILERSTACK_URL=https://base.example.com KILERSTACK_TOKEN=<token>
  ```

- Check that the Postgres container of the instance can reach the cloud database. `pg_dump` and `psql` run inside that container.
- Start with an empty project. If schema `public` already has objects, the import stops and asks for `--clean`.

## What moves and what does not

| Moves | Does not move |
|---|---|
| Extensions that the Postgres image has (the report lists each one) | `pg_cron` and `pg_net` as extensions. kilerstack has its own `cron` and `net` schemas. |
| Schema `public` and other user schemas, with data | Storage **files**. Only buckets, object rows and policies on `storage.*` move. |
| Auth tables: `users`, `identities`, `sessions`, `refresh_tokens`, `mfa_*` | Other auth tables with rows (SSO, SAML, OAuth clients). The report lists them. |
| Triggers on auth tables, such as "create profile on sign-up" | |
| Rows of `cron.job` (when the cron shim exists), `supabase_realtime` publication members, `schema_migrations` | |

Passwords and refresh tokens move as they are.

## CLI

1. Run a dry run. It reads both sides, restores the schema into a scratch database, and changes nothing in the project:

   ```sh
   kilerstack db import <ref> "$CLOUD_DB_URL" --dry-run
   ```

2. Read the report. Fix every line under `ERRORS` and every `schema check error`. Read the `warnings` and the lines marked `!!`.
3. Run the import:

   ```sh
   kilerstack db import <ref> "$CLOUD_DB_URL"
   ```

   You can set `KILERSTACK_SOURCE_DB_URL` instead of the argument.
   The URL goes to the container through the environment of `docker exec`, never through arguments. kilerstack masks it in errors.

4. Check the result. See "Check it worked".
5. At cutover, run a second pass to bring the newest data. **This replaces the data in the project:**

   ```sh
   kilerstack db import <ref> "$CLOUD_DB_URL" --clean
   ```

   `--clean` drops the public objects of the project and empties the copied auth tables first. Use it only on a project that you can lose.

Add `--json` to print the full report.

### Read the report

- `extensions`: `present` (already there), `install` (kilerstack installs it), `shim` (`pg_cron`, `pg_net`) or `unavailable` (the image does not have it).
- `auth tables`: source rows and copied rows for each table. `dropped` lists source columns that the project does not have. `!!` marks dropped columns that hold data.
- `storage metadata`: bucket and object rows and the number of policies.
- `cron jobs`, `realtime publication` and `migration history` appear when the source has them.

## Panel

1. Open **Database > Import**.
2. Paste the `postgresql://` URL in **Source database URL**. Optionally paste the **Cloud anon key**. The panel says if the keys match and users keep their sessions.
3. Press **Run dry run** and read the report.
4. Press **Start import**. The import runs as a background job. The page shows its progress.
5. To replace existing data, tick **Replace existing data in this project** and type the project name to confirm.
6. Read the counts in step 4. A row marked as different has fewer or more copied rows than the source.

The panel keeps the URL for a short time between the dry run and the import. If it expired, run the dry run again.

## API

```sh
curl -s -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/db/import" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H 'content-type: application/json' \
  -d '{"source_url":"postgresql://...","dry_run":true,"clean":false}'
```

The answer has `report`, `seconds` and, on failure, `message` (status `422`). The call returns when the import ends. It can take minutes.

## Check it worked

Run these in [SQL Editor](/how-to/run-sql) as `postgres`, on both the cloud database and the project. The numbers must match.

```sql
select count(*) from auth.users;
select count(*) from auth.identities;
select schemaname, relname, n_live_tup from pg_stat_user_tables order by 1, 2;
select count(*) from public.<your_table>;
```

Then:

1. Run `curl "$URL/auth/v1/health"` and `curl "$URL/rest/v1/" -H "apikey: $ANON"`.
2. Sign in with a real user and the old password.
3. Open **Authentication > Users** and compare the count.
4. If the source has storage buckets, copy the files separately. kilerstack moved only the metadata. See [Buckets and files](/how-to/buckets-and-files).
5. Run `kilerstack db migrations <ref>`. The history of the cloud project is there.

## If it fails

- **`source_url must be a postgres:// URL`**: use a URL that starts with `postgres://` or `postgresql://`.
- **`the project already has N object(s) in schema public; pass --clean to replace them`**: use an empty project, or add `--clean` if you can lose the data.
- **`source query failed: ...`**: the Postgres container cannot reach or log in to the source. Check host, port, user and password from inside the container.
- **`the source has no auth.users table`**: the URL does not point to a Supabase database.
- **`auth.<table>: ...` under PROBLEM**: the column mapping failed. Read the line. The project cannot take that column type.
- **`extension <name> is not available in this Postgres image`**: objects that use it fail to restore. Choose another Postgres image or remove the objects.
- **`pg_restore: ...`**: the restore of schema `public` failed. Read the failing command in the message. Run the dry run to see all schema errors at once.
- **`import finished with N error(s); see the report`**: the import stopped. Read `ERRORS`. Fix them and run again with `--clean`.
- **`An import is already running.`** (panel): wait for the job, or press **Start over** on the Import page.
- **Users must sign in again**: the project does not use the cloud JWT secret. Create the project with `--jwt-secret`.
