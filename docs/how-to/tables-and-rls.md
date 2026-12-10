# Tables, row level security and policies

Create a table, turn on row level security (RLS), write policies, and test them as a real user.

## Before you start

- You need a running project. See [Create a project](/how-to/create-project).
- A table in schema `public` is open to the API. With RLS off, anyone with the anon key can read and write it.
- With RLS on and no policy, apps get no rows. Service role requests still see every row.

## Panel

### Create a table

1. Open **Table Editor** and press **New table**.
2. Pick the **Schema** and type a **Name**.
3. Edit the columns. A new table starts with `id uuid` (primary key, default `gen_random_uuid()`) and `created_at timestamptz` (default `now()`).
   For each column you can set **Type**, **Default value**, **Primary**, **Is nullable**, **Is unique** and **Define as array**.
4. Add foreign keys with **Add foreign key relationship to new table**. Pick the actions for update and delete: **No action**, **Cascade**, **Restrict**, **Set null** or **Set default**.
5. Keep **Enable Row Level Security (RLS)** on. This is the recommended setting.
6. Tick **Enable Realtime** if apps must receive changes. See [Realtime](/how-to/realtime).
7. Check **Data API access**. If you turn it off, kilerstack revokes all rights on the table from `anon` and `authenticated`.
8. Read the **SQL preview**. Press **Save**.

The panel runs the SQL shown in the preview. It does not hide any step.

### Change a table

- Select a table, then use the table menu to edit it, duplicate it (with or without rows), or drop it.
  **Also drop objects that depend on it (cascade)** adds `CASCADE`.
- Press **Definition** to read the SQL of the table.
- Use the column menu to add, edit or delete a column.

### Edit rows

1. Open the table. The **Data** tab shows the rows.
2. Press **Insert row** to add a row. Use a row menu to **Edit row**, **Duplicate row**, **Copy row** or **Delete row**.
3. For each column choose **Value**, **NULL** or **Default**.
4. Use **Sort and filter** or type in the filter box to narrow the rows. A big table shows **Count not available** until you ask for the count.

### Enable RLS

- In the Table Editor, press **Enable RLS** on a table that shows **RLS off**.
- Or open **Authentication > Policies** and use **Enable RLS** or **Disable RLS** on the table.
- To turn RLS on for every new table in `public`, use **Automatically enable Row Level Security (RLS) on new tables** on **Authentication > Policies**. It sets up a database event trigger. **Remove trigger** turns it off.

### Write a policy

1. Open **Authentication > Policies**.
2. Pick a table and press **Create policy**. You can also press `Ctrl K` and search **Create policy**.
3. Start from a template, or fill the form:
   - **Policy name**
   - **Policy command**: `SELECT`, `INSERT`, `UPDATE`, `DELETE` or `ALL`
   - **Policy behavior**: **Permissive** or **Restrictive**
   - **Target roles**: leave all unticked to apply the policy to every role
   - **USING expression** (which rows the command may see or change)
   - **WITH CHECK expression** (which new rows the command may write)
4. Read the **SQL preview**. Press **Save policy**.

Templates for tables include:

| Template | What it does |
|---|---|
| Enable read access for all users | Anyone can read every row. |
| Read access for signed-in users | Any signed-in user can read. |
| Enable insert for authenticated users only | Any signed-in user can add rows. |
| Enable users to view their own data only | Needs a `user_id` column. Users read their own rows. |
| Enable insert, update or delete for users based on user_id | Three templates. They need a `user_id` column. |
| Policy with table joins | Needs tables `teams` and `members`. |
| Policy to implement Time To Live (TTL) | Needs a `created_at` column. |
| Block the anonymous role (restrictive) | Every other policy must also pass. |

Example of the "own rows" policy:

```sql
create policy "Users read their own rows" on public.todos
  for select to authenticated
  using ((select auth.uid()) = user_id);
```

To change or delete a policy, use the actions of the policy on the same page. The Table Editor shows policies read only.

### Test with Run as

1. Open **SQL Editor**.
2. Select **authenticated** in **Run as** and pick a user in **As user**. Run `select * from public.todos`.
3. Switch to **anon** and run it again.

You can also test in the Table Editor. Use the **Role** picker (**Viewing as ...**) and pick **Authenticated** to choose a user.
A write as `anon` or `authenticated` runs under RLS and then rolls back. The panel says: "Saving is a test: row level security decides, then the change is rolled back."
Use the role `postgres` to save data. See [Run SQL](/how-to/run-sql).

### Export rows

1. Select the rows, or none to take the whole table.
2. Press **Export data** and pick **Export as CSV**, **Export as JSON** or **Export as SQL**.

- The export holds at most 200000 rows. For more rows, the file name says `first-200000-rows`.
- CSV cells that start with `=`, `+`, `-` or `@` get a leading `'`. This stops a spreadsheet from running them as a formula. Plain numbers stay as they are.

### Import rows

CSV import is not available in the panel. Use the [SQL Editor](/how-to/run-sql) with `INSERT`, or `COPY` through `psql`.
See [Run SQL](/how-to/run-sql#connect-with-psql).

## API

All calls need an [admin token](/how-to/admin-tokens). The base is `/api/admin/projects/<ref>`.

| Call | Use |
|---|---|
| `GET /policies?schema=public` | List policies. |
| `POST /policies` | Create a policy. |
| `PUT /policies` with `{"original":"<old name>","spec":{...}}` | Replace a policy. |
| `DELETE /policies?schema=public&table=todos&name=<policy name>` | Delete a policy. |
| `POST /policies/rls` with `{"schema":"public","table":"todos","enabled":true}` | Enable or disable RLS. |
| `POST /policies/auto-rls` with `{"enabled":true}` | Turn the automatic RLS trigger on or off. |
| `GET /db/export?schema=public&table=todos&format=csv` | Download rows. `format` is `csv`, `json` or `sql`. |
| `POST /db/row` | Insert, update or delete a row. Body: `schema`, `table`, `op`, `values`, `keys`, `role`, `user_id`. |

A policy body has `schema`, `table`, `name`, `command`, `behavior`, `roles`, `using` and `check`.

```sh
curl -s -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/policies" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H 'content-type: application/json' \
  -d '{"schema":"public","table":"todos","name":"Users read their own rows","command":"SELECT","behavior":"permissive","roles":["authenticated"],"using":"(select auth.uid()) = user_id","check":""}'
```

To change tables from code, use SQL. Use [`db push`](/how-to/push-migrations) for versioned changes.

## Check it worked

1. Open **Authentication > Policies**. The table shows **RLS on** and your policy.
2. In the SQL Editor, run as `anon`. The result has no rows that the policy hides.
3. Run as `authenticated` with a user. The result has the rows of that user.
4. Run the **Advisors** checks. They report "RLS Disabled in Public", "RLS Enabled, No Policy" and "RLS Policy Always True". See [Logs and advisors](/how-to/logs-and-advisors).

## If it fails

- **A table has "RLS is on with no policies"**: add a policy. Apps get no rows until you do.
- **The app gets an empty list, no error**: RLS hides the rows. Test with **Run as** and the same user.
- **`new row violates row-level security policy`**: the insert fails the `WITH CHECK` expression. Check the `user_id` value.
- **`permission denied for table ...`**: the role has no grant. Check **Data API access** of the table. Grants come from the table, not from the policy.
- **The table is missing in the app**: PostgREST exposes schema `public` only by default. See [Move from Supabase cloud](/guide/migrate#_7-exposed-schemas).
- **The new table is not in the API yet**: the panel reloads the schema cache after DDL. If you created the table elsewhere, run `notify pgrst, 'reload schema'`.
- **`The database refused the policy.`**: the form shows the Postgres message. Fix the expression. The policy names must be unique for each table.
- **A save in the Table Editor "does nothing" as `anon`**: the role picker rolls it back by design. Switch the role to `postgres`.
