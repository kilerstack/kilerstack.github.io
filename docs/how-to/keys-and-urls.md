# Keys and URLs

Find the URL and the keys of a project, choose the right key, and rotate the keys.

## Before you start

- A running project. See [Create a project](/how-to/create-project).
- Every project has its own JWT secret. It signs two keys.

| Key | Role | Use it in |
|---|---|---|
| anon key | `anon` | Apps and browsers. Row level security limits it. |
| service_role key | `service_role` | Your servers only. It bypasses row level security. |

Never ship the service_role key inside an app.

## Project URL

A project has two addresses.

| Mode | URL | When |
|---|---|---|
| Path mode | `http://<server>/p/<ref>` | The server has no `KILERSTACK_BASE_DOMAIN`. |
| Host mode | `https://<ref>.<base domain>` | The server has `KILERSTACK_BASE_DOMAIN`. The scheme comes from `KILERSTACK_URL_SCHEME` (default `https`). |

In path mode the origin is `KILERSTACK_PUBLIC_URL`, or the listen address when that is not set.
Host mode needs a wildcard DNS record. See [Deploy to a server](/guide/deploy).

The gateway accepts both forms on every server. Use the form that kilerstack prints.

## Panel

Find the URL and the keys in one of these places:

- **Connect** in the top bar: the URL and the anon key, with code for your framework.
- **Settings > General**: the URL and the ref.
- **Settings > API Keys**: the anon key and the service_role key. Select **Reveal** to show a key. A revealed key hides itself after 30 seconds. Each reveal and copy goes to the kilerstack log.

## CLI

```sh
kilerstack project keys <ref>            # URL, anon key, service_role key
kilerstack project keys <ref> --secret   # also the JWT secret
kilerstack project keys <ref> --json
```

The command works on the server itself.

## API

```sh
curl "$KILERSTACK_URL/api/admin/projects/<ref>/keys" -H "Authorization: Bearer $KILERSTACK_TOKEN"
curl "$KILERSTACK_URL/api/admin/projects/<ref>/keys?secret=true" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The answer has `ref`, `url`, `anon_key` and `service_role_key`. With `?secret=true` it also has `jwt_secret`.
The project list never carries keys.

## Send a key with a request

Each request to a project needs the key in the `apikey` header, or in the `apikey` URL parameter. `supabase-js` does this for you.

```sh
curl "$URL/rest/v1/" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
```

If `Authorization` is missing, the gateway copies the key into it.

## Rotate the keys

Rotate when a key leaked, or when a person who knew the service_role key leaves.

**This ends every user session of the project.** The old anon and service_role keys stop working at once. Apps that hold the old anon key fail until you update them.

### Panel

1. Open **Settings > API Keys**.
2. Select **Rotate keys...**.
3. Type `rotate` to confirm.
4. Select **Rotate keys**.
5. Copy both new keys from the page that opens.

The new keys stay visible later in **Overview** and **Settings > API Keys**.

### API

```sh
curl -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/rotate-keys" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The answer has the new `anon_key` and `service_role_key`. There is no CLI command for rotation.

### What happens

1. kilerstack makes a new JWT secret and signs two new keys.
2. Auth and REST restart with the new secret.
3. kilerstack deletes all rows in `auth.sessions` and `auth.refresh_tokens`.
4. Realtime gets the new secret.

After a rotation, update every place that holds a key:

- Your app builds (anon key).
- Your servers and CI (service_role key).
- Webhooks and scripts that call the project.

Edge Functions read `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from the project record. Call one function to check it after a rotation.

If you migrated from Supabase cloud and run both in parallel, the cloud keys and the kilerstack keys no longer match after a rotation.

## Check it worked

```sh
curl -s -o /dev/null -w '%{http_code}\n' "$URL/auth/v1/health" -H "apikey: $NEW_ANON_KEY"   # 200
curl -s -o /dev/null -w '%{http_code}\n' "$URL/auth/v1/health" -H "apikey: $OLD_ANON_KEY"   # 401
```

## If it fails

| Answer | Cause and fix |
|---|---|
| `401 No API key found in request` | Send the `apikey` header. |
| `401 Invalid authentication credentials` | The key is wrong, from another project, or from before a rotation. Copy the current key. |
| `503 Project is not running` | Start the project. See [Start, stop and delete a project](/how-to/start-stop-delete-project). |
| `404 Project not found` | Check the ref in the URL. |
| `keys changed, but the containers did not restart` | The keys are new, but a container did not come back. Run `kilerstack project stop <ref>` and then `kilerstack project start <ref>`. |
