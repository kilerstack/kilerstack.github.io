# Push migrations

Apply SQL migration files to a project and see which ones ran.

## Before you start

- Create a project. See [Create a project](/how-to/create-project).
- Create an admin token and set the CLI variables. See [Admin tokens](/how-to/admin-tokens).

```sh
export KILERSTACK_URL=https://base.example.com KILERSTACK_TOKEN=<token>
```

- Put your migration files in a directory. The Supabase layout works: `supabase/migrations/<version>_<name>.sql`.

## CLI

### Push a directory

1. Run a dry run first:

   ```sh
   kilerstack db push <ref> ./supabase/migrations --dry-run
   ```

   The dry run applies every pending file in one transaction, lists all errors, and rolls back. Nothing changes.

2. Fix the errors the dry run lists.
3. Push the files:

   ```sh
   kilerstack db push <ref> ./supabase/migrations
   ```

4. List the applied versions:

   ```sh
   kilerstack db migrations <ref>
   ```

### Push single files

A file path takes any name. The files run in the order you give.

```sh
kilerstack db push <ref> complete_scheme_new.sql 006_a.sql 007_b.sql
```

You can mix directories and files in one call. Files from one directory run in order of their version.

### Read the result

```
db push: 2 applied, 1 already applied, 0 failed
  applied          20240101000000_init.sql   12 stmts
  already_applied  20240102000000_users.sql  4 stmts
```

| Status | Meaning |
|---|---|
| `applied` | The file ran and kilerstack recorded it. |
| `already_applied` | The version is in the history. kilerstack did not run the file again. |
| `would_apply` | Dry run: the file has no errors. |
| `has_errors` | Dry run: at least one statement failed. |
| `failed` | The file failed. The push stopped. |

Add `--json` to print the full result. It lists `files`, `applied`, `already_applied`, `failed` and `warnings`.

### How the push works

- A directory takes only files named `<digits>_<name>.sql`. kilerstack ignores other `.sql` files in it and prints a warning. Pass such a file by its path to apply it.
- The version of `20240101000000_init.sql` is `20240101000000` and the name is `init`. For `complete_scheme_new.sql`, version and name are both `complete_scheme_new`.
- Two files with the same version stop the push. Rename one of them.
- Each file runs in one transaction together with its history row. If a statement fails, that file rolls back.
- The first failing file stops the push. Files before it stay applied. Fix the file and run the same command again.
- Two pushes to one project run one after the other.
- The history is in `supabase_migrations.schema_migrations (version, statements[], name)`. This is the Supabase CLI format.
- After a push that applied files, kilerstack reloads the PostgREST schema cache.

### What kilerstack skips or changes

- Statements run as role `postgres` with `search_path = "$user", public, extensions`.
- If a statement fails with SQLSTATE 42501 (`permission denied`), it runs once more as `supabase_admin`. The result lists such statements as notes.
- `BEGIN`, `COMMIT` and `START TRANSACTION` lines are dropped. kilerstack wraps the file itself.
- `CREATE INDEX CONCURRENTLY` runs as a plain `CREATE INDEX`. A transaction cannot hold `CONCURRENTLY`.
- `create`, `drop` and `alter extension pg_cron` and `pg_net` are skipped with a warning. kilerstack has its own cron and net schemas. See [Cron jobs](/how-to/cron-jobs).
- `ALTER DATABASE postgres SET ...` runs on the project database, which is named `p_<ref>`.
- The owner of the project database becomes `postgres` on the first push.

## API

```sh
curl -s -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/db/push" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H 'content-type: application/json' \
  -d '{"files":[{"name":"20240101000000_init.sql","sql":"create table public.t(id int);"}],"dry_run":true}'

curl -s "$KILERSTACK_URL/api/admin/projects/<ref>/db/migrations" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

- The request body can be 64 MB at most.
- The answer is `200` when no file failed. It is `422` with the same JSON when a file failed.
- `db/migrations` returns `{"migrations":[{"version","name","statements"}]}`.

## Check it worked

1. Run `kilerstack db migrations <ref>`. Each pushed file is in the list.
2. Run the same `db push` again. Every file shows `already_applied`.
3. Open **Database > Migrations** in the panel for the same list. Open **Table Editor** to see the new tables.

## If it fails

- **`no migration files found`**: the directory has no `<digits>_<name>.sql` file. Pass the files by path.
- **`files "a.sql" and "b.sql" share version ...`**: rename one file so that the versions differ.
- **`dry run found errors in N file(s)`** or **`push stopped at a failing file`**: read the `ERROR in <file>, statement <n>` lines. They show the statement and the Postgres message.
- **`project not found`** (404): check the `<ref>` with `kilerstack project list`.
- **`connect to project DB`** (500): start the project. See [Start, stop and delete a project](/how-to/start-stop-delete-project).
- **`error: KILERSTACK_TOKEN is not set`**: create a token and export it. See [Admin tokens](/how-to/admin-tokens).
- **A skipped extension statement in the warnings**: this is expected for `pg_cron` and `pg_net`.
- **A file ran on the old schema**: a file that is `already_applied` does not run again. Add a new migration file for each change. Do not edit an applied file.
- For a one-off statement outside the history, use [Run SQL](/how-to/run-sql).
