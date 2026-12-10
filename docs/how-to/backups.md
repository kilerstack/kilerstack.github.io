# Back up and restore a project

Take backups, download them, restore them into a new project, and prove that a restore works.

## Before you start

- kilerstack backs up every project each night. You do not have to set anything.
- A backup holds the project database (`pg_dump -Fc`) and, when the project has files, a `.storage.tar.gz` of its Storage files.
- A backup does **not** hold project settings: SMTP, OAuth providers and function secrets. Write them down or script them.
- A backup does **not** hold function source code. Keep your functions in Git.
- Files are in `<data dir>/backups/<ref>/<UTC timestamp>.dump`. For a copy on another server, see [Off-server backups](/how-to/offsite-backups).
- The CLI needs `KILERSTACK_URL` and `KILERSTACK_TOKEN`. See [Admin tokens](/how-to/admin-tokens).

## Schedule and retention

| Setting | Value |
|---|---|
| Nightly run | 03:00 server local time. |
| Change the hour | `KILERSTACK_BACKUP_HOUR=<0-23>`, then restart `kilerstack serve`. |
| Turn the nightly run off | `KILERSTACK_BACKUP=off`. |
| Nightly retention | The newest backup of each of the last 7 days, of each of the last 4 weeks (ISO weeks, UTC), and always the newest one. |
| Manual backups | Kept until you delete them. |
| Backups before a project delete | The panel takes one (kind `pre-delete`) before it deletes a project. It stays until you delete it. |

Backups of a deleted project stay. The instance **Settings** page lists them as **Orphan backups**, with **Download** and **Delete...**.
You can restore them with the CLI or the API.

## Panel

Open **Database > Backups** in the project.

**Back up now**
1. Open the **Scheduled backups** tab.
2. Click **Back up now**. The row shows `in progress...` until it ends.
3. If it fails, the page shows the error. Click **Retry**.

**Download**
1. In the row, click **Download** for the database dump.
2. Open the row menu for **Download files** (the Storage archive). The entry shows only when the backup has files.

**Restore**
1. Open the **Restore to a new project** tab.
2. Click **Restore to new project...** in the row of the backup.
3. Type a name for the new project. Click **Restore to new project**.
4. Wait for the steps to finish. Click **Open project**.

A restore always creates a **new** project. The current project does not change.
The new project gets new keys. Users sign in again, and your app needs the new URL and keys.

The **Off-site** column shows `yes` or `local only` for each backup.

## CLI

```sh
kilerstack backup run <ref>          # back up one project now (kind manual)
kilerstack backup run --all          # like the nightly run: all projects, then prune
kilerstack backup list               # all projects
kilerstack backup list <ref>         # one project
kilerstack backup list --json
kilerstack backup download <id> out.dump              # database dump
kilerstack backup download <id> out.tar.gz --storage  # Storage files
kilerstack backup delete <id>
```

`backup list` shows the ID, project, kind, UTC time, sizes and `OFF-SITE`.

### Restore

```sh
kilerstack backup restore <id> --name "My app (restored)"
kilerstack backup restore <id> --name "My app" --ref <ref> --jwt-secret <secret>
```

| Flag | Effect |
|---|---|
| `--name` | Name of the new project. Default: `<old name> (restored)`. |
| `--ref` | Ref of the new project. Default: a random ref. The ref must not exist. |
| `--jwt-secret` | JWT secret of the new project. Default: a new secret. |

Use `--jwt-secret` with the secret of the old project to keep its API keys and user sessions valid.
Use `--ref` with the old ref only after you delete the old project. Both give you the same URL and keys again.
To read the old secret before you delete the project, run `kilerstack project keys <ref> --secret`. See [Keys and URLs](/how-to/keys-and-urls).

Output:

```
restored backup 12 into new project <ref> (<name>)
url: https://...
```

## API

| Route | What |
|---|---|
| `GET /api/admin/backups?ref=<ref>` | List. Leave out `ref` for all projects. |
| `GET /api/admin/projects/{ref}/backups` | List of one project. |
| `POST /api/admin/projects/{ref}/backups` | Back up now. Answer 201 with the backup. |
| `POST /api/admin/backups/run-all` | Nightly run now. |
| `GET /api/admin/backups/{id}/download` | Database dump. Add `?part=storage` for the Storage archive. |
| `DELETE /api/admin/backups/{id}` | Delete the files and the row (and the bucket copy). |
| `POST /api/admin/backups/{id}/restore` | Body `{"name": "...", "ref": "...", "jwt_secret": "..."}`. Answer 201 with `ref`, `name`, `url`, `status`. |

## Test a restore

Test a restore before you need it. Do it once after you set up backups.

1. Run `kilerstack backup run <ref>` and note the ID from `backup list`.
2. Run `kilerstack backup restore <id> --name "restore test"`.
3. Open the new project. Check that your tables and row counts match. Check that files open.
4. Sign in with an existing user and password. Old sessions stay invalid unless you pass `--jwt-secret` of the old project.
5. Delete the test project. See [Start, stop and delete a project](/how-to/start-stop-delete-project).
6. Settings are not restored. Set SMTP and providers again in the new project if you keep it.

## Check it worked

- `kilerstack backup list <ref>` shows a new row. The `DATABASE` size is not zero.
- For a project with files, the `STORAGE` column shows a size.
- After a restore, the panel's **Home** shows the new project as running.

## If it fails

| Message | Cause and fix |
|---|---|
| `backup not found` (404) | The ID is wrong. Run `kilerstack backup list`. |
| `pg_dump: ...` | The dump failed. Check that the project runs, then retry. The message holds the `pg_dump` output. |
| `backup file is missing: ...` | The file left the disk and has no bucket copy. See [Off-server backups](/how-to/offsite-backups). |
| `backup file X is missing and has no off-server copy` | Same cause. Only an off-server copy can bring the file back. |
| `storage archive is missing: ...` | The `.storage.tar.gz` left the disk. Restore from another backup. |
| `ref "X" already exists` | The ref is in use. Delete that project first, or pick another ref. |
| `restore into project X failed (the project was kept): ...` | The restore stopped half way. Read the error (`pg_restore: ...` lists up to 5 lines). Delete project `X` or fix the cause and restore again. |
| `this backup has no storage archive` (404) | The project had no files at backup time. Download without `--storage`. |
| `bad backup id` (400) | The ID is not a number. |

See also: [Off-server backups](/how-to/offsite-backups), [Update and roll back](/how-to/update-and-rollback), [Troubleshooting](/how-to/troubleshooting).
