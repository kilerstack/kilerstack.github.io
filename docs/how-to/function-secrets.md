# Set function secrets

Give your Edge Functions settings and secret values, such as API keys, as environment variables.

## Before you start

- You have a project. A function reads secrets with `Deno.env.get('NAME')`.
- Secrets are stored per project. Every function of the project sees every secret.
- The API takes names with letters, digits and `_`. A name starts with a letter or `_`. The limit is 128 characters.
- The panel is stricter: capital letters `A-Z`, digits and `_`, and the name starts with a capital letter.
- Names that start with `SUPABASE_` are reserved. kilerstack sets them.
- All secrets together may not pass 32 KB.

## Variables every function gets

| Name | Value |
|---|---|
| `SUPABASE_URL` | API URL of the project, reachable from inside the functions runtime. |
| `SUPABASE_ANON_KEY` | The anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | The service role key. It bypasses RLS. Keep it on the server. |
| `SUPABASE_DB_URL` | Postgres connection string of the project. |

You cannot change these four. They follow the project. After you rotate the project keys, functions get the new keys within a few seconds.

## Panel

Open **Edge Functions > Secrets**.

1. In **Add or replace secrets**, type a name and a value. Values may have several lines (PEM keys, JSON). Click **Add another** for more rows.
2. To add many secrets at once, open **Paste .env** and paste `KEY=value` lines. Comment lines are ignored.
   You can also paste several lines into a name field.
3. Click **Save**. A name that exists gets the new value.
4. To replace one value later, open the row menu and click **Replace value**.
5. To remove a secret, open the row menu, click **Delete...** and confirm.

The page lists **Custom secrets** and **Default secrets**. The custom list shows the name, a digest and the time of the last change. The digest is the first 12 hex digits of the SHA-256 of the value.
Compare two digests to see whether two projects hold the same value. You cannot read a saved value back.

## API

```sh
# set and delete in one call
curl -X PUT "$KILERSTACK_URL/api/admin/projects/$REF/functions/secrets" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H "Content-Type: application/json" \
  -d '{"set": {"STRIPE_KEY": "sk_live_...", "REGION": "eu"}, "delete": ["OLD_KEY"]}'
# 204 No Content

# names only
curl "$KILERSTACK_URL/api/admin/projects/$REF/functions/secrets" -H "Authorization: Bearer $KILERSTACK_TOKEN"

# names, digests and update times
curl "$KILERSTACK_URL/api/admin/projects/$REF/functions/secrets/meta" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The CLI has no secrets command. Use the panel or the API.

## Rotate a secret

1. Create the new value at the provider.
2. Set the same name with the new value (panel or `PUT`). The next request opens a fresh function process with the new value.
3. Check the digest changed on the **Secrets** page.
4. Revoke the old value at the provider.

To rotate the project keys, use [Keys and URLs](/how-to/keys-and-urls). Rotation ends all user sessions.

## Check it worked

Deploy a function that returns `Deno.env.get('REGION')` and call it. See [Deploy an Edge Function](/how-to/deploy-functions).
Never return secret values from a function you keep.

## If it fails

| Message | Cause and fix |
|---|---|
| `empty value for NAME; use delete` | The API refuses empty values. Put the name in `delete`. |
| `NAME: names that start with SUPABASE_ are reserved` | Pick another name. |
| `invalid key "NAME"` | Use letters, digits and `_`. Start with a letter or `_`. |
| `secrets are larger than 32 KB in total` | Remove a secret or shorten values. Secrets travel in one request header. |
| Panel: `Use A-Z, 0-9 and _, and start with a letter.` | Use capital letters. Rename the secret. |
| Panel: `No KEY=value lines found in the pasted text.` | Check the pasted text. Each line needs `KEY=value`. |

See also: [Deploy an Edge Function](/how-to/deploy-functions), [Troubleshooting](/how-to/troubleshooting).
