# Create a project

Make a new project with its own database, auth, storage and functions.

## Before you start

- A running kilerstack server. See [Getting started](/guide/getting-started).
- For the panel: the admin password.
- For the CLI: a shell on the server, with the same `KILERSTACK_*` environment as `kilerstack serve`.
- For the API: an admin token. See [Admin tokens](/how-to/admin-tokens).

A project takes about 30 seconds to create.

## Panel

1. Open **Projects**.
2. Select **New project**.
3. Enter a **Name** (up to 64 characters).
4. Enter a **Ref**, or leave it empty. The panel then makes a ref from the name.
5. Open **Use an existing JWT secret** only when you move a project from Supabase cloud. See [Import from Supabase](/how-to/import-from-supabase).
6. Select **Create project**.

The panel shows the steps. When it says **Project is ready**, select **Open project**.

The ref cannot change later. The name can change in **Settings > General**.

The panel form has no fields for email confirmation, site URL, redirect URLs or auth mode. Use the CLI or the API for those.

## CLI

```sh
kilerstack project create myapp
```

The command prints the URL, the anon key and the service_role key.

| Flag | Meaning |
|---|---|
| `--ref REF` | The ref. Use 4-30 characters: `a-z` and `0-9`, start with a letter. Default: 20 random letters. |
| `--jwt-secret S` | Use an existing JWT secret (at least 32 characters). You can set `KILERSTACK_JWT_SECRET` instead. |
| `--confirm-email` | Require email confirmation. This needs SMTP. Without the flag, sign-up confirms every address at once. |
| `--site-url U` | Set `GOTRUE_SITE_URL`: where links in emails send users. |
| `--redirect-url U,U` | Allowed redirect URLs, comma separated. Wildcards work, for example `myapp://**`. |
| `--auth-mode builtin\|container` | Run Auth inside the kilerstack process, or in its own container. Default: `KILERSTACK_AUTH` of the server (`container`). |
| `--json` | Print the project as JSON. |

Example for a mobile app:

```sh
kilerstack project create myapp --ref myapp --confirm-email \
  --site-url https://myapp.example.com --redirect-url 'myapp://**'
```

`project create` works on the server itself. It does not use `KILERSTACK_URL` or a token. For Auth modes, see [Switch components](/how-to/switch-components).

List projects with `kilerstack project list`. Show keys with `kilerstack project keys <ref>`.

## API

```sh
curl -X POST "$KILERSTACK_URL/api/admin/projects?wait=true" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"myapp","ref":"myapp"}'
```

Body fields: `name` (required), `ref`, `jwt_secret`, `confirm_email`, `site_url`, `redirect_urls` (one comma-separated string), `auth_mode`.

- Without `?wait=true` the API answers `202` at once with status `creating`. Poll `GET /api/admin/projects/<ref>` until `status` is `running`.
- With `?wait=true` the API answers `201` when the project runs. It answers `500` with a message when creation fails.
- Creation stops after 10 minutes.

## What you get

- A database named `p_<ref>`.
- An Auth service and a REST service.
- Storage, Edge Functions and Realtime through the same gateway.
- A URL, an anon key and a service_role key. See [Keys and URLs](/how-to/keys-and-urls).

A new project has no SMTP. Set it in the panel before real users arrive. See [SMTP and emails](/how-to/smtp-and-emails).

## Check it worked

```sh
kilerstack project list
curl "$KILERSTACK_URL/api/admin/projects/<ref>" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The status is `running`. In the API answer, `containers.auth` and `containers.rest` are `running`.

## If it fails

| Message | Cause and fix |
|---|---|
| `name is required (max 64 chars)` | Give a name of 1 to 64 characters. |
| `ref: use 4-30 chars, a-z and 0-9, start with a letter` | Change the ref. |
| `ref already exists` / `ref is being created` (409) | Pick another ref. |
| `jwt_secret must have at least 32 chars` | Use a longer secret. |
| `auth_mode must be builtin or container` | Fix the value. |

In the panel, a failed creation shows an error box with **Retry** and **Delete project**. In the API, `GET /api/admin/projects` lists a failed creation with status `error` and a message. `DELETE /api/admin/projects/<ref>` dismisses it.
