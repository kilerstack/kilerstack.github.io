# Update kilerstack and roll back

Build a new kilerstack binary, put it on your server, and go back to the old one if something breaks.

## Before you start

- You can log in to the server with SSH and your key.
- You have the source on your machine, and Go installed (the version in `go.mod`). kilerstack has no release binaries yet.
- You know the name of the systemd unit. The default is `kilerstack`.
- Restarting kilerstack does **not** stop project containers. Only the gateway is down for a few seconds.
  Requests in that time fail. Choose a quiet time.

## 1. Take a backup first

```sh
kilerstack backup run --all
kilerstack backup list
```

Check that every project has a new row. See [Back up and restore a project](/how-to/backups).
The meta database (project list, settings, tokens) is not part of a project backup. This page does not cover its backup.

## 2. Update the source

```sh
cd kilerstack
git pull
go vet ./...
go test ./...
```

## 3. Set the deploy target once

Copy the example and edit it. Git ignores `.deploy.env`.

```sh
cp .deploy.env.example .deploy.env
```

```sh
KILERSTACK_DEPLOY_HOST=root@your-server
KILERSTACK_DEPLOY_KEY=$HOME/.ssh/id_ed25519
KILERSTACK_DEPLOY_SERVICE=kilerstack
```

| Setting | Meaning |
|---|---|
| `KILERSTACK_DEPLOY_HOST` | SSH target. |
| `KILERSTACK_DEPLOY_KEY` | SSH private key file. |
| `KILERSTACK_DEPLOY_SERVICE` | systemd unit to restart. Default `kilerstack`. Only `a-z`, `0-9`, `_` and `-` are allowed. |

You can also set these as environment variables.

## 4. Deploy

```sh
scripts/deploy.sh
```

The script does this:

1. It runs `go vet ./...`.
2. It builds a `linux/arm64` binary with `CGO_ENABLED=0`.
3. It copies the binary to `/usr/local/bin/kilerstack.new` on the server.
4. It copies the current `/usr/local/bin/kilerstack` to `/usr/local/bin/kilerstack.prev`.
5. It moves the new binary into place and restarts the unit.
6. It waits up to 60 seconds for `/healthz` on `127.0.0.1:8000`.

On success it prints `kilerstack is up`. On failure it prints `kilerstack did not come up` and the last 20 log lines.

The script builds for **arm64** only. For an x86-64 server, change `GOARCH=arm64` in `scripts/deploy.sh`. It also checks health on port `8000`. Change it if your gateway uses another port.

What restarts: the kilerstack process (gateway, panel, admin API, nightly backup loop, builtin Auth and Realtime).
What keeps running: Postgres, PostgREST, the functions runtime and any other container.

## 5. Check after the deploy

- `curl -sf http://127.0.0.1:8000/healthz` on the server answers `ok`.
- `curl -sI https://<panel host>/login` shows `Strict-Transport-Security`.
- Open the panel. Open each project's **Home**.
- Call one Edge Function. See [Deploy an Edge Function](/how-to/deploy-functions).
- If a project uses SMTP, send one real mail. See [SMTP and emails](/how-to/smtp-and-emails).
- Read **Logs > Gateway (kilerstack)** for warnings. See [Logs and advisors](/how-to/logs-and-advisors).

Version check: `kilerstack version` prints `kilerstack dev` and `/api/admin/info` returns `"version": "dev"`. Builds carry no version number yet.
To tell two builds apart, compare checksums: `sha256sum /usr/local/bin/kilerstack /usr/local/bin/kilerstack.prev`.

## Roll back

Copy the old binary back and restart. This takes about a minute.

```sh
ssh root@your-server 'cp /usr/local/bin/kilerstack.prev /usr/local/bin/kilerstack && systemctl restart kilerstack'
```

Then run the checks above.

- `kilerstack.prev` holds only **one** old version. The next deploy overwrites it.
- A rollback does not undo changes that the new version made to the meta database. This page cannot say which releases change it.
  If a rollback fails to start, read `journalctl -u kilerstack -n 50`.
- A rollback of a **switch** (Auth, Realtime, Functions) is a different step. See [Switch to the builtin components](/how-to/switch-components).

## Images on the server

kilerstack pins the images it starts (Postgres, PostgREST, GoTrue, edge-runtime, and the builtin functions runtime).
A new kilerstack version may pin a new tag. Docker pulls the missing image at the next start.

The builtin functions image `ghcr.io/kilerstack/functions` can be **private** on GHCR. Then the server cannot pull it.
Build it on your machine and load it on the server:

```sh
scripts/build-functions-image.sh --platform linux/arm64
docker save ghcr.io/kilerstack/functions:0.1.0 | ssh root@your-server docker load
```

Use the tag that `ImageFunctions` has in `internal/config/config.go`. Load the image again each time that tag or its content changes.
Then restart kilerstack. Or set `KILERSTACK_FUNCTIONS_IMAGE` to a mirror you control.

Changing the Postgres image of an existing cluster is not supported. Restore a backup into a new instance instead.

## Check it worked

- `scripts/deploy.sh` prints `kilerstack is up`.
- The panel opens, and every project shows as running.
- `ls -l /usr/local/bin/kilerstack*` on the server lists `kilerstack` and `kilerstack.prev`.

## If it fails

| Message | Cause and fix |
|---|---|
| `set KILERSTACK_DEPLOY_HOST (env or .deploy.env)` | Create `.deploy.env` or export the variable. Same for `KILERSTACK_DEPLOY_KEY`. |
| `bad KILERSTACK_DEPLOY_SERVICE` | The unit name has a character that is not allowed. |
| `kilerstack did not come up` | The new binary does not start. Read the log lines the script prints. Roll back. |
| `Permission denied (publickey)` | The key or host is wrong. Test with `ssh -i <key> <host>`. |
| `exec format error` in the journal | The binary has the wrong CPU type. Build for the server's CPU. |
| Functions fail after the update, `pull access denied` | The functions image is private. Load it by hand (above). |

See also: [Troubleshooting](/how-to/troubleshooting), [Deploy to a server](/guide/deploy).
