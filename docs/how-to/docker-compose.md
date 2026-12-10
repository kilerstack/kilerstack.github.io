# Run everything with Docker Compose

Start the panel, the gateway, Postgres and all projects with one `docker compose up -d`.

## How it works

The repository has a `compose.yaml`. It starts one `kilerstack` container. That container holds the panel, the gateway and the admin API.

The `kilerstack` container then starts Postgres and the project containers through the Docker socket of the host. These containers are siblings of the `kilerstack` container, not children of it.

Because of this, the `kilerstack` service has three special settings:

| Setting | Reason |
|---|---|
| `/var/run/docker.sock` is mounted | kilerstack runs `docker` commands on the host engine. |
| `network_mode: host` | The sibling containers publish their ports on the host's `127.0.0.1`. The server must reach them there. Function containers also reach the gateway on the Docker bridge address. |
| The data directory has the same path inside and outside the container | kilerstack gives this path to the sibling containers as a bind mount. The host engine resolves it, not the container. |

A second service, `functions-image`, builds the builtin Edge Functions image on the first start and then exits. The image `ghcr.io/kilerstack/functions` is private, so a normal user builds it from `images/functions`.

## Before you start

- A Linux server with Docker Engine and the Compose plugin (`docker compose version` works).
- OrbStack on macOS also works. Docker Desktop is not tested: it needs host networking turned on.
- About 2 GB of free RAM and 5 GB of disk.
- Internet access on the first start. Docker pulls the Postgres, PostgREST and Caddy images, and builds two images.
- A checkout of the repository:

```sh
git clone https://github.com/kilerstack/kilerstack && cd kilerstack
```

## Steps

1. Copy the settings file.

   ```sh
   cp .env.example .env
   ```

2. Open `.env`. Set `KILERSTACK_DATA_DIR` to an absolute path on the host. The default is `/var/lib/kilerstack`.

3. Set `KILERSTACK_ADMIN_PASSWORD`, or leave it empty. An empty value makes kilerstack create a password on the first start.

4. Start the stack.

   ```sh
   docker compose up -d
   ```

   The first start takes a few minutes. Compose builds two images, and kilerstack pulls the Postgres image and creates the cluster.

5. Wait until the server is healthy.

   ```sh
   docker compose ps
   ```

   The `kilerstack` service must show `healthy`.

6. Read the admin password.

   ```sh
   docker compose exec kilerstack sh -c 'cat "$KILERSTACK_DATA_DIR/.admin_password"'
   ```

7. Open `http://127.0.0.1:8000` on the Docker host. Sign in with the admin password.

To reach the panel from your laptop, open an SSH tunnel:

```sh
ssh -L 8000:127.0.0.1:8000 user@your-server
```

## Use the CLI

The `kilerstack` binary is inside the container. Run it with `docker compose exec`:

```sh
docker compose exec kilerstack kilerstack project create myapp
docker compose exec kilerstack kilerstack project list
docker compose exec kilerstack kilerstack project keys <ref>
```

The CLI inside the container logs in with the stored admin password. No token is needed.

To deploy files from the host, put them inside the data directory. Only that path is visible in the container.
First load your `.env` file into the shell:

```sh
set -a; . ./.env; set +a
mkdir -p "$KILERSTACK_DATA_DIR/deploy" && cp -r supabase/functions "$KILERSTACK_DATA_DIR/deploy/"
docker compose exec kilerstack kilerstack functions deploy <ref> "$KILERSTACK_DATA_DIR/deploy/functions"
```

Replace `<ref>` with the project ref.

Or run the CLI on your own machine with `KILERSTACK_URL` and `KILERSTACK_TOKEN`. See [Admin tokens](/how-to/admin-tokens).

## Settings that you can change

All settings are in `.env`. Run `docker compose up -d` after each change. Compose then recreates the `kilerstack` container. Project containers keep running.

| Variable | Default | Meaning |
|---|---|---|
| `KILERSTACK_DATA_DIR` | `/var/lib/kilerstack` | Data directory on the host. Use an absolute path. |
| `KILERSTACK_INSTANCE` | `main` | Name prefix of every container, network and volume: `ks-<instance>-*`. |
| `KILERSTACK_PORT_RANGE` | `8000-8999` | Ports on the host. The first port is the gateway and the panel. |
| `KILERSTACK_LISTEN` | `127.0.0.1:8000` | Address of the panel and the gateway. |
| `KILERSTACK_AUTH`, `KILERSTACK_REALTIME`, `KILERSTACK_FUNCTIONS` | `builtin` | Set `container` to run the Supabase image instead. See [Switch components](/how-to/switch-components). |
| `KILERSTACK_IMAGE` | `kilerstack:local` | Image of the server. See [Upgrade](#upgrade). |

SMTP and off-server backup settings are in `.env.example` as comments. See [SMTP and emails](/how-to/smtp-and-emails) and [Off-server backups](/how-to/offsite-backups).

## HTTPS with Caddy

The compose file has an optional `caddy` service. It uses on-demand TLS, as described in [Deploy to a server](/guide/deploy).

1. Create two DNS records that point to the server: `base.example.com` and `*.base.example.com`.
2. Set these values in `.env`:

   ```sh
   KILERSTACK_BASE_DOMAIN=base.example.com
   KILERSTACK_PUBLIC_URL=https://base.example.com
   KILERSTACK_URL_SCHEME=https
   COMPOSE_PROFILES=tls
   ```

3. Open ports `80` and `443` in the firewall.
4. Allow the Docker networks to reach the gateway. Without this rule, every Edge Function call to its own project waits until it times out.

   ```sh
   ufw allow from 172.16.0.0/12 to any port 8000 proto tcp
   ```

5. Start the stack.

   ```sh
   docker compose up -d
   ```

`COMPOSE_PROFILES=tls` turns the `caddy` service on for every later `docker compose` command. Without it, add `--profile tls` each time.

Caddy asks the gateway before it requests a certificate. The gateway answers only for the panel host and for existing projects.

If you use Cloudflare, keep the records DNS-only. The free plan does not cover a second-level wildcard.

## Where the data lives

| What | Where |
|---|---|
| Secrets (`.admin_password`, `.db_password`), storage files, local backups, function files | `KILERSTACK_DATA_DIR` on the host |
| Postgres data | Docker volume `ks-<instance>-pgdata` |
| Deno module cache of the functions runtime | Docker volume `ks-<instance>-fndeno` |
| Caddy certificates | Docker volume `<compose project>_caddy_data` |

## Back up

Run a backup of every project, then copy the data directory off the server:

```sh
set -a; . ./.env; set +a
docker compose exec kilerstack kilerstack backup run --all
tar -czf kilerstack-data.tar.gz -C / "${KILERSTACK_DATA_DIR#/}"
```

The data directory holds the database dumps in `backups/`. It also holds `.db_password`. Keep this file with the dumps. Without it you cannot read the Postgres volume.

Set an S3-compatible bucket to copy every backup off the server automatically. See [Off-server backups](/how-to/offsite-backups) and [Backups](/how-to/backups).

## Upgrade

Build the new version from the checkout:

```sh
git pull
docker compose up -d --build
```

Compose builds the image again and recreates the `kilerstack` container. Project containers keep running. The gateway is down for a few seconds.

To use a release image instead of building, set `KILERSTACK_IMAGE` in `.env`:

```sh
KILERSTACK_IMAGE=ghcr.io/kilerstack/kilerstack:<tag>
```

Then run `docker compose pull kilerstack && docker compose up -d`.

To roll back, set the previous tag in `KILERSTACK_IMAGE`, or check out the previous commit. Then run `docker compose up -d --build`.

## Stop and remove

Stop only the server:

```sh
docker compose stop kilerstack
```

The Postgres container and the project containers keep running. They are not part of the compose project.

Remove the compose services:

```sh
docker compose down
```

This also leaves Postgres, the projects and their volumes in place. To delete them, run this on the host. It removes **all data of the instance**:

```sh
scripts/instance-clean.sh main
```

Use your own instance name in place of `main`. Delete the data directory by hand if you want it gone.

## Limits

- **The Docker socket gives root on the host.** The `kilerstack` container runs as root, on the host network, with the socket. A flaw in kilerstack, or a stolen admin token, can become a root compromise of the server. Keep the panel behind HTTPS, use a long admin password and keep the server on one purpose.
- **Host networking needs Linux.** Docker Desktop for Mac and Windows is not tested.
- **Rootless Docker is not tested.**
- **The functions image is built, not pulled.** The registry image is private. The first `up` builds it. Set `KILERSTACK_FUNCTIONS_IMAGE` to use another image, and `KILERSTACK_FUNCTIONS=container` to use the Supabase runtime instead.
- **One compose project per host and instance.** Two stacks on one host need different `KILERSTACK_INSTANCE`, `KILERSTACK_PORT_RANGE` and `COMPOSE_PROJECT_NAME` values.

## Check it worked

```sh
docker compose ps
curl -s http://127.0.0.1:8000/healthz
docker compose exec kilerstack kilerstack project create smoke
```

`/healthz` answers `ok`. The repository also has a test that does the same steps, with its own instance and ports:

```sh
scripts/compose-test.sh
```

## If it fails

| Symptom | Cause and fix |
|---|---|
| `kilerstack` is `unhealthy` or restarts | Run `docker compose logs kilerstack`. The first start can take two minutes. |
| `bind source path does not exist` or a mount error in a project container | The data directory has a different path inside and outside the container. Use an absolute `KILERSTACK_DATA_DIR`, and keep both sides equal in `compose.yaml`. |
| `address already in use` | Another service uses a port in `KILERSTACK_PORT_RANGE`. Change the range, then run `docker compose up -d`. |
| `permission denied` on `/var/run/docker.sock` | The container must run as root. Do not set `user:` for the service. |
| Function calls return `503` for a few seconds | The functions container is starting. Retry. |
| Function calls hang, or functions cannot reach their project | The firewall blocks the Docker networks. Allow `172.16.0.0/12` to port `8000`. |
| The functions image build fails | The build needs internet access to pull `golang` and `denoland/deno`. Run `docker compose build functions-image` and read the error. |
| Caddy gets no certificate | Check the DNS records and that ports `80` and `443` are open. Run `docker compose logs caddy`. |

More symptoms are in [Troubleshooting](/how-to/troubleshooting).
