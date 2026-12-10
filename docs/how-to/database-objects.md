# Manage database objects

Create and change functions, triggers, indexes, types, extensions, publications and Vault secrets. See what roles and settings the database has.

## Before you start

- You need a running project. See [Create a project](/how-to/create-project).
- All pages are under **Database** in the panel. Each page has a **Schema** picker. System schemas are hidden or read only.
- Everything here also works with SQL. Use [Run SQL](/how-to/run-sql) or [Push migrations](/how-to/push-migrations) for changes that you want in version control.
- The forms on these pages run on the admin connection, which is the `supabase_admin` user. A statement may run for 60 seconds. After it, kilerstack reloads the PostgREST schema cache.
  The SQL Editor and `db push` run as `postgres`. Objects that you create in a form can have a different owner than objects that you create in the SQL Editor. Check the owner if grants matter.

## What each page can do

| Page | View | Create | Change | Delete |
|---|---|---|---|---|
| **Schema Visualizer** | Tables and foreign keys as a graph | No | No | No |
| **Tables** | Tables, views, materialized views, foreign tables, columns, constraints, estimated rows and size | No. Use [Table Editor](/how-to/tables-and-rls). | Realtime switch | No |
| **Functions** | Functions and procedures | Yes | Yes (SQL) | Yes |
| **Triggers** | Triggers and event triggers | Yes | Yes | Yes |
| **Enumerated Types** | Enums and other custom types | Enums | No | No |
| **Extensions** | Available and enabled extensions | Yes (switch on) | No | Yes (switch off) |
| **Indexes** | Indexes with definition and scan counts | Yes | No | Yes |
| **Publications** | Publications and their tables | No. Use SQL. | Yes (flags, tables) | No. Use SQL. |
| **Roles** | Roles of the database | No | No | No |
| **Settings** | Version, size, connection string, server settings | No | No | No |

## Panel

### Functions

1. Open **Database > Functions** and pick a **Schema**. Filter by **Return type** and **Security** (**Definer** or **Invoker**).
2. Press **New function**. The sheet opens with a template:

   ```sql
   create or replace function public.my_function()
   returns void
   language plpgsql
   set search_path = ''
   as $$
   begin
     -- your code here
     null;
   end;
   $$;
   ```

3. Edit the SQL and press **Save function**. The definition must start with `create or replace function` (or `create function`, or the same for `procedure`).
4. To change a function, open its row and press **Edit function**. To delete it, use the row menu.

Use `security definer` only with `set search_path = ''`. A definer function runs with the rights of its owner.

### Triggers

1. Open **Database > Triggers** and press **New trigger**.
2. Fill the form:
   - **Name**: name it after what it does, for example `set_updated_at`.
   - **Table**: the table to watch.
   - **Events**: **Insert**, **Update**, **Delete**. The API also accepts `TRUNCATE`.
   - **Trigger type**: `BEFORE`, `AFTER` or `INSTEAD OF`.
   - **Orientation**: `ROW` or `STATEMENT`.
   - **Function to trigger**: the list shows only functions that return `trigger`.
3. Save. The panel runs `create trigger ... execute function schema.name()`.

To edit a trigger, use **Edit trigger**. The panel drops the old trigger and creates the new one in one request. If the create fails, the old trigger stays.
Use the **Enabled** switch to turn a trigger off without deleting it. Use **Delete trigger...** to remove it.
**Event triggers** are read only. Create them with SQL.

### Indexes

1. Open **Database > Indexes** and press **Create index**.
2. Pick the **Table**, the **Columns** and the **Index type**: `btree` (default), `hash`, `gin`, `gist`, `brin` or `spgist`.
3. Tick **Unique** if needed. Give a name, or leave it empty. The placeholder is `table_column_idx`.
4. Press **Create index**.

The **Scans** column shows how often Postgres used an index. An index with no scans costs write time.
An index that belongs to a constraint cannot be deleted here. Drop the constraint instead.
The panel creates the index without `CONCURRENTLY`. A big table is locked for writes while the index builds. Use SQL on a quiet moment.

### Enumerated types

1. Open **Database > Enumerated Types** and press **Create type**.
2. Enter **Schema**, **Name**, an optional **Description** and the **Values**, one for each line.
3. Save.

Values are permanent. After you create the type you cannot delete or reorder its values in the panel.
The new type appears in the type list of the Table Editor.

### Extensions

1. Open **Database > Extensions**. Use **Enabled only** to filter.
2. Turn the switch on to enable an extension. The panel runs `create extension if not exists ... schema extensions cascade`.
3. To disable an extension, turn the switch off and type the extension name to confirm. The dialog lists the objects that depend on it. Dropping removes its functions and types.

`pg_cron` and `pg_net` cannot be enabled. kilerstack provides its own. The **Used by** column links to **Cron jobs**. See [Cron jobs](/how-to/cron-jobs).
An extension that the Postgres image does not have answers `extension <name> is not available`.

### Publications

1. Open **Database > Publications**. The list shows each publication and its flags: **Insert**, **Update**, **Delete**, **Truncate**.
2. Change a flag with its switch.
3. Open a publication to choose its tables. A publication that covers every table shows "This publication covers every table".

kilerstack creates `supabase_realtime` for every project. Realtime reads only that publication. See [Realtime](/how-to/realtime).
Create other publications with SQL: `create publication my_pub for table public.orders;`.

### Roles

**Database > Roles** lists the roles with the flags **Superuser**, **Can log in**, **Create roles**, **Create databases**, **Replication**, **Bypass RLS** and the number of connections. The page is read only.
Create or change roles with SQL. All projects share one Postgres cluster and its roles.

### Settings

**Database > Settings** shows the Postgres version, the database size, the connection string, the connection pools of PostgREST and Auth, and server settings (read only values of the running server).
The page has no pooler. Clients connect directly.

- **Reset the database password:** change `KILERSTACK_DB_PASSWORD` and clean the instance, or run `alter role postgres password '...'` in the SQL Editor.
- **Network restrictions:** use the firewall or the reverse proxy of the host.
- **Connection logging:** run `alter system set log_connections = on` in the SQL Editor. It applies to the whole instance.

For a `psql` connection string, see [Run SQL](/how-to/run-sql#connect-with-psql).

### Vault secrets

1. Open **Database > Extensions** and turn on `supabase_vault`.
2. Add a secret with SQL:

   ```sql
   select vault.create_secret('my-secret-value', 'my_secret_name', 'optional description');
   ```

3. Open **Settings > Vault** to see the names, descriptions, ids and update times. The panel never shows the values.

Read a value in SQL with `select decrypted_secret from vault.decrypted_secrets where name = 'my_secret_name';`.
Function secrets are separate. See [Function secrets](/how-to/function-secrets).

### Webhooks and HTTP requests

The panel has no page for database webhooks. Use a trigger that calls `net.http_post`, or a cron job.
**Database > Cron jobs > HTTP requests** lists the requests that `net.http_get`, `net.http_post` and `net.http_delete` sent. See [Cron jobs](/how-to/cron-jobs#call-an-http-endpoint-from-a-job).

```sql
create function public.notify_order() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(url := 'https://example.com/hook', body := to_jsonb(new));
  return new;
end $$;

create trigger orders_notify after insert on public.orders for each row execute function public.notify_order();
```

## API

All calls need an [admin token](/how-to/admin-tokens). The base is `/api/admin/projects/<ref>/db/catalog`. `oid` comes from the list calls.

| Call | Use |
|---|---|
| `GET /tables`, `/columns`, `/graph` | Read tables, columns and the graph. |
| `GET /functions`, `GET /function?oid=...` | List functions or read one. |
| `POST /function` with `{"sql":"create or replace function ..."}` | Create or replace a function. |
| `DELETE /function?oid=...` | Drop a function. |
| `GET /triggers` | List triggers. |
| `POST /triggers` with `{"schema","table","name","timing","orientation","function":"schema.name","events":["INSERT"],"replace":""}` | Create a trigger. `replace` names a trigger to replace. |
| `PUT /triggers/enable` with `{"schema","table","name","enabled":true}` | Enable or disable a trigger. |
| `DELETE /triggers?schema=...&table=...&name=...` | Drop a trigger. |
| `GET /types`, `POST /types` with `{"schema","name","description","values":["a","b"]}` | List or create enums. |
| `GET /indexes`, `POST /indexes` with `{"schema","table","name","method","columns":["a"],"unique":false}` | List or create indexes. |
| `DELETE /indexes?schema=...&name=...` | Drop an index. |
| `GET /publications`, `GET\|PUT /publications/{name}/tables`, `PUT /publications/{name}` | Read publications. `PUT .../tables` takes `{"schema","table","enabled"}`. `PUT /publications/{name}` takes the flags `Insert`, `Update`, `Delete`, `Truncate`. |
| `GET /roles`, `GET /settings` | Roles and server settings. |

Other base paths: `GET /api/admin/projects/<ref>/db/extensions`, `PUT .../db/extensions/{name}` with `{"enabled":true,"cascade":false}`, and `GET .../db/vault`.

## Check it worked

1. Create a function and a trigger. Insert a row. The trigger runs.
2. Open **Database > Indexes**. The new index is in the list.
3. Run `select * from pg_extension;` in the SQL Editor. The enabled extension is there.
4. Run `select * from pg_publication_tables where pubname = 'supabase_realtime';`. Your table is there if you switched Realtime on.

## If it fails

- **`The definition must start with CREATE OR REPLACE FUNCTION (or PROCEDURE).`**: begin the SQL with one of those phrases. Other statements do not go through this form.
- **`Name, table and function (schema.name) are required.`**: fill all trigger fields. Write the function as `schema.name`.
- **`Pick at least one event.`**: tick Insert, Update or Delete.
- **`Unknown index type ...`**: use `btree`, `hash`, `gin`, `gist`, `brin` or `spgist`.
- **`pg_cron is provided by kilerstack. See Cron.`** (409): you cannot enable `pg_cron` or `pg_net`. Use the `cron` and `net` schemas.
- **`extension <name> is not available`** (404): the Postgres image does not ship it. See [Components and switches](/guide/components#trade-offs).
- **`cannot drop extension ... because other objects depend on it`**: the disable dialog lists them. Remove them first, or confirm the cascade.
- **A function returns `permission denied for schema ...`**: grant `usage` on the schema to the calling role, or use `security definer` with a fixed `search_path`.
- **`supabase_vault` shows "The Vault extension is not enabled"**: turn the extension on first.
- **A trigger does not fire**: check that **Enabled** is on and that the trigger event matches your statement.
