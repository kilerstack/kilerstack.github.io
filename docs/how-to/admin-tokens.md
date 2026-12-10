# Admin tokens

Make a token for the CLI, scripts and CI. A token gives full control of the kilerstack server.

## Before you start

- A token works like the admin password. Treat it like a secret.
- Tokens start with `gbt_`. kilerstack stores only a hash of the token. It shows the token once.
- Create one token for each person, machine or pipeline. Then you can revoke one without the others.

## Panel

1. Open **Projects**, then **Instance settings**.
2. Under **Admin tokens**, select **Create token**.
3. Enter a name (up to 64 characters), for example `macbook`.
4. Copy the token from the dialog. The dialog shows it only once.

The table lists each token with its name, creation day and last use.
To revoke a token, select **Revoke...** in its row and confirm. The CLI or script that uses it stops working.

## CLI

```sh
kilerstack token create ci
kilerstack token list
kilerstack token revoke <id>
```

- `token create` prints the token on stdout and a note on stderr. Capture it with `TOKEN=$(kilerstack token create ci)`.
- `token list` shows ID, name, creation time and last use.
- `token revoke` takes the numeric ID from the list.

The `token` commands work on the server itself, on the database of the instance. They need the same `KILERSTACK_*` environment as `kilerstack serve`.

## API

```sh
curl -X POST "$KILERSTACK_URL/api/admin/tokens" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"ci"}'
```

The answer (`201`) has `token`, `id`, `name` and `created_at`.

```sh
curl "$KILERSTACK_URL/api/admin/tokens" -H "Authorization: Bearer $KILERSTACK_TOKEN"          # list, no token values
curl -X DELETE "$KILERSTACK_URL/api/admin/tokens/<id>" -H "Authorization: Bearer $KILERSTACK_TOKEN"   # 204
```

## Use a token

Send it as a Bearer token:

```sh
curl "$KILERSTACK_URL/api/admin/projects" -H "Authorization: Bearer gbt_..."
```

For the CLI, set two variables:

```sh
export KILERSTACK_URL=https://base.example.com
export KILERSTACK_TOKEN=gbt_...
kilerstack db push <ref> ./supabase/migrations
kilerstack functions deploy <ref> ./supabase/functions
```

Commands that call the server over HTTP use these variables: `db`, `functions` and `backup`.
If `KILERSTACK_URL` is empty, the CLI uses `http://127.0.0.1:<first port of the port range>`.
If `KILERSTACK_TOKEN` is empty on the server itself, the CLI logs in with `KILERSTACK_ADMIN_PASSWORD` or the file `<data dir>/.admin_password`.
Away from the server, a missing token gives the error `KILERSTACK_TOKEN is not set`.

See [Admin API](/how-to/admin-api) for every route.

## Handle tokens safely

1. Keep tokens in a secret store or in CI secrets, not in the repository.
2. Use HTTPS for `KILERSTACK_URL` when the server is on the internet.
3. Revoke a token when a person leaves or a laptop is lost.
4. Check **Last used** from time to time. Revoke tokens you do not know.
5. Do not paste a token into chat or tickets.

A token has no scope: it can do everything the panel can do. Per-project or read-only tokens are not documented and do not exist in the code.

## Check it worked

```sh
curl -s -o /dev/null -w '%{http_code}\n' "$KILERSTACK_URL/api/admin/session" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The answer is `200`. After a revoke, the same call gives `401`.

## If it fails

| Message | Cause and fix |
|---|---|
| `401 invalid admin token` | The token is wrong, revoked, or lacks the `gbt_` prefix. Create a new one. |
| `KILERSTACK_TOKEN is not set (create one with: kilerstack token create <name>)` | Set the variable. |
| `name is required (max 64 chars)` | Give a name of 1 to 64 characters. |
| `token <id> not found` | Check the ID with `kilerstack token list`. |
| `cannot reach <url>` | Check `KILERSTACK_URL` and that the server runs. |
