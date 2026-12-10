# Deploy an Edge Function

Write a function, deploy it to a project, and call it from your app.

## Before you start

- You have a running project. See [Create a project](/how-to/create-project).
- You have an admin token. See [Admin tokens](/how-to/admin-tokens).
- The CLI reads two settings:

```sh
export KILERSTACK_URL=https://base.example.com
export KILERSTACK_TOKEN=<admin token>
```

Without `KILERSTACK_URL` the CLI uses the local server. See [CLI and operations](/guide/operations).

## 1. Write the function

A function is a folder with an `index.ts` file. The folder name is the function name.

```
supabase/functions/
  hello-world/index.ts
  _shared/cors.ts        shared code (any top-level name that is not a function)
  deno.json              optional import map
```

The name must start with a letter. Use letters, digits, `-` and `_`. The limit is 63 characters.
The names `secrets` and `logs` are reserved.

```ts
// supabase/functions/hello-world/index.ts
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const { name } = await req.json().catch(() => ({ name: 'world' }))

  // Call your own project as the caller (RLS applies).
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  )
  const { count } = await supabase.from('profiles').select('*', { count: 'exact', head: true })

  return new Response(JSON.stringify({ message: `Hello ${name}!`, profiles: count }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
```

- Use `Deno.serve(handler)`. The forms `Deno.serve(options, handler)` and `export default { fetch }` also work.
- Read settings with `Deno.env.get(...)`. See [Function secrets](/how-to/function-secrets).
- Use `SUPABASE_SERVICE_ROLE_KEY` only on the server. It bypasses RLS.
- Do not add CORS headers for the gateway. The gateway sets CORS itself and removes `Access-Control-*` headers from the function.

### Older code that uses `serve()`

Older Supabase examples import `serve` from `https://deno.land/std@.../http/server.ts`.
Deno 2 removed the API this import needs. The `builtin` runtime (`KILERSTACK_FUNCTIONS=builtin`) replaces the import with a small stand-in that calls `Deno.serve`.
Change new code to `Deno.serve`. The stand-in only exists to keep old functions running.
It scans the function's own files and `_shared`. It does not scan remote modules.

## 2. Deploy

```sh
kilerstack functions deploy <ref> ./supabase/functions
```

Output:

```
deployed hello-world (v1, verify_jwt)
1 deployed, 1 in the project
```

### Options

| Flag | Effect |
|---|---|
| `--only a,b` | Deploy only these functions. |
| `--no-verify-jwt a,b` | Turn `verify_jwt` off for these functions. |
| `--prune` | Remove deployed functions that are not in the folder. |
| `--json` | Print the result as JSON. |

Every deploy sets `verify_jwt` to on, unless you list the function in `--no-verify-jwt`.
Deploy a public function (a webhook, for example) with the flag every time:

```sh
kilerstack functions deploy <ref> ./supabase/functions --only stripe-webhook --no-verify-jwt stripe-webhook
```

Use `--prune` with care. It deletes every function that is missing from the folder.

### Flat files

The folder may also hold plain `<name>.ts` files. The CLI deploys `hello.ts` as `hello/index.ts`.
It uses this form only when the folder has no function folders.

### List what is deployed

```sh
kilerstack functions list <ref>
```

## 3. Call the function

The URL is `<project URL>/functions/v1/<name>`. See [Keys and URLs](/how-to/keys-and-urls).

```js
const { data, error } = await supabase.functions.invoke('hello-world', {
  body: { name: 'Ada' },
})
```

```sh
curl -i -X POST "<project URL>/functions/v1/hello-world" \
  -H "Authorization: Bearer <anon key>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Ada"}'
```

With `verify_jwt` on, the caller must send a valid project JWT in `Authorization`.
The anon key, the service role key and a signed-in user's token all pass.
When the `Authorization` header is missing, the gateway uses the `apikey` header instead.
A path after the name goes to your function: `/functions/v1/hello-world/extra/path`.

## Panel

Open **Edge Functions** in the project.

1. **New function** shows the CLI steps. It also takes a `.tar.gz` or `.zip` of your `supabase/functions` folder.
   Every folder with an index file becomes a function. A function that exists is replaced.
2. Click a function. The tabs are **Overview** (calls, errors, run time), **Logs** (the newest 100 requests), **Code** (read-only source) and **Settings**.
3. Click **Test** to open the test panel. Choose the method, the authorization (anon key, service role key, a signed-in user, or none), a path, headers and a body. Click **Send Request**.
4. In **Settings**, switch **Verify JWT** on or off. Turning it off asks you to confirm, because anyone on the internet can then call the function.
5. In **Settings**, **Invoke function** shows a snippet for curl and supabase-js. **Delete function** removes it.

The test panel signs a token for a chosen user. The token is valid for 5 minutes.
The Overview numbers live in memory for 24 hours and reset when kilerstack restarts.

## API

All routes need an admin token: `Authorization: Bearer <token>`.

| Route | What |
|---|---|
| `GET /api/admin/projects/{ref}/functions` | List. |
| `POST /api/admin/projects/{ref}/functions` | Deploy. The body is a `.tar.gz` or `.zip` (max 64 MB). Query: `only`, `no_verify_jwt`, `prune=true`. |
| `PATCH /api/admin/projects/{ref}/functions/{slug}` | Body `{"verify_jwt": false}`. |
| `DELETE /api/admin/projects/{ref}/functions/{slug}` | Remove the files and the record. |
| `GET /api/admin/projects/{ref}/functions/{slug}/download?format=tar.gz` | Download the source. Use `format=zip` for a zip. |
| `POST /api/admin/projects/{ref}/functions/{slug}/invoke` | Test request from the server. Body: `{method, path, query, headers, body, auth, user_id}`. `auth` is `anon`, `service`, `user` or `none`. |
| `GET /api/admin/projects/{ref}/functions/logs?tail=200` | Last lines of the shared runtime log. Max 2000. |

Deploy without the CLI:

```sh
tar -czf - -C supabase/functions . |
  curl -X POST "$KILERSTACK_URL/api/admin/projects/$REF/functions?no_verify_jwt=webhook" \
       -H "Authorization: Bearer $KILERSTACK_TOKEN" --data-binary @-
```

The archive may hold the project root. The server finds `functions/` or `supabase/functions/` itself.

## Check it worked

1. Run `kilerstack functions list <ref>`. The function shows with its version.
2. Call the function with curl. The status is 200.
3. Call it without a key. With `verify_jwt` on, the status is 401 and the body says `Missing authorization header`.

## If it fails

| Message or status | Cause and fix |
|---|---|
| `no function found` | The folder has no `<name>/index.ts`. Fix the layout. |
| `function name "..." is not valid: use letters, digits, - and _, start with a letter, max 63 chars` | Rename the folder. |
| `function X is not in the archive` | The name in `--only` does not match a folder. |
| `no_verify_jwt: function X is not in the archive` | The name in `--no-verify-jwt` does not match a folder. |
| 401 `Missing authorization header` | Send `Authorization: Bearer <key>` or the `apikey` header. |
| 401 `Invalid JWT` | The key is wrong, expired, or belongs to another project (or the keys were rotated). |
| 404 `Requested function was not found` | The name is wrong or the function is not deployed. |
| 413 `archive is larger than 64 MB` | Remove large files. Dotfiles are skipped already. |
| 503 `Function runtime is unavailable` | Docker or the runtime container is down. Retry. The first request after a restart can fail once. |
| 546 `WORKER_LIMIT` | The function passed its memory, CPU or time limit. Limits: `KILERSTACK_FN_MEMORY_MB` (256), `KILERSTACK_FN_TIMEOUT_MS` (150000). |

A request in the moment of a deploy can fail once. Retry it.

See also: [Function secrets](/how-to/function-secrets), [Logs and advisors](/how-to/logs-and-advisors), [Troubleshooting](/how-to/troubleshooting).
