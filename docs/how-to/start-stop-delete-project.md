# Start, stop, rename and delete a project

Control the life of a project: stop it, start it again, restart it, rename it, or remove it.

## Before you start

- You need the project ref. List refs with `kilerstack project list`.
- Stop and delete need care. See the notes in each section.

## Stop a project

A stopped project keeps its database, files and functions. Requests to it fail with `503 Project is not running` until you start it again.

### Panel

1. Open the project, then **Settings > General**.
2. Select **Stop project**.
3. Confirm in the dialog.

### CLI

```sh
kilerstack project stop <ref>
```

### API

```sh
curl -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/stop" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The answer is `204`.

## Start a project

kilerstack waits until the project is healthy (up to 2 minutes). The command also repairs a project that is already running.

- **Panel:** **Settings > General**, then **Start project**.
- **CLI:** `kilerstack project start <ref>`
- **API:** `POST /api/admin/projects/<ref>/start` answers `204`.

## Restart a project

Restart stops and starts the Auth and REST containers. Apps see a short gap.

- **Panel:** **Projects**, the menu of the project, **Restart**. Or **Settings > General**, **Restart project**.
- **CLI and API:** run stop, then start.

## Rename a project

The name changes. The ref and the URL do not change.

- **Panel:** **Settings > General**, edit **Project name**, select **Save changes**.
- **API:**

```sh
curl -X PATCH "$KILERSTACK_URL/api/admin/projects/<ref>" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"New name"}'
```

Use 1 to 64 characters. The CLI has no rename command.

## Delete a project

**Delete removes the database, all users, the stored files and the functions with their secrets. You cannot undo it.** Apps that use the project stop working at once.

Take a backup first if you may need the data. See [Backups](/how-to/backups).

### Panel

1. Open **Settings > General**, or the project menu in **Projects**.
2. Select **Delete project**.
3. Read the list of what the panel removes.
4. Keep **Take a backup first** selected. The backup stays after the delete. If the backup fails, the panel deletes nothing.
5. Type the project name.
6. Select **Delete project**.

### CLI

```sh
kilerstack project delete <ref> --yes
```

The command refuses to run without `--yes`. It takes no backup.

### API

```sh
curl -X DELETE "$KILERSTACK_URL/api/admin/projects/<ref>?confirm=<name or ref>" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

`confirm` must be the project name or the ref. Without it the API answers `400`. A good delete answers `204`.

To keep a backup, call `POST /api/admin/projects/<ref>/backups` before you delete.

### What is removed

- The containers of the project.
- The database `p_<ref>` and the project row.
- The storage files in `<data dir>/storage/<ref>`.
- Cron runners and other per-project services stop.

Backups of the project stay. Find them with `kilerstack backup list`, or in **Instance settings > Orphan backups**.

## Check it worked

```sh
kilerstack project list
```

The status column shows `stopped` after a stop, `running` after a start, and the project is gone after a delete.

With the gateway:

```sh
curl -s -o /dev/null -w '%{http_code}\n' "$URL/auth/v1/health" -H "apikey: $ANON_KEY"
```

You get `503` for a stopped project, `200` for a running one, and `404` for a deleted one.

## If it fails

| Message | Cause and fix |
|---|---|
| `project not found` (404) | Check the ref. |
| `add ?confirm=<project name or ref>; delete removes the database and all data` | Add `?confirm=`. |
| `delete removes the database and all data of "<ref>"; add --yes to confirm` | Add `--yes`. |
| `Backup failed, nothing was deleted: ...` (panel) | Fix the backup problem, or clear **Take a backup first** and accept the risk. |
| `This project is already being deleted.` (panel) | Wait for the job to end. |
| Start times out | Read the container logs: `GET /api/admin/projects/<ref>/logs?service=auth`. See [Logs and advisors](/how-to/logs-and-advisors). |

After you restart the kilerstack server, it makes the containers match the stored state: running projects start again, stopped projects stay stopped.
