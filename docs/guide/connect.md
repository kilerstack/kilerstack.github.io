# Connect your app

## Project URL

Each project has two equivalent addresses:

| Mode | URL | When |
|---|---|---|
| Path mode | `http://<server>/p/<ref>` | Local development, no DNS needed |
| Host mode | `https://<ref>.<base domain>` | Production. Needs `KILERSTACK_BASE_DOMAIN` and a wildcard DNS record |

Use host mode in production. `supabase-js` stores the session under a key that comes from the first label of the URL,
so host mode with a stable ref keeps users signed in across app versions.

## Keys

Every project has its own JWT secret and two keys signed with it:

- **anon key:** for your app. Row level security decides what it can do.
- **service_role key:** for your servers only. It bypasses row level security. Never ship it in an app.

Find them in the panel (**Connect** in the top bar, or Settings > API Keys) or with `kilerstack project keys <ref>`.
Rotating the keys (Settings > API Keys) ends every session of that project.

## Services

All the usual `supabase-js` entry points work through the same URL:

```js
supabase.auth            // /auth/v1      GoTrue
supabase.from('table')   // /rest/v1      PostgREST
supabase.storage         // /storage/v1   kilerstack Storage
supabase.channel('x')    // /realtime/v1  Realtime
supabase.functions       // /functions/v1 edge-runtime
```

## Sign-in providers

Configure Google, Apple and GitHub in the panel (Auth > Sign In / Providers). The callback URL to paste into the
provider's console is `https://<ref>.<base domain>/auth/v1/callback`. For native sign-in on mobile
(`signInWithIdToken`), list every client ID that may issue tokens.

## Server-side code

Edge Functions get `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` like on Supabase, so
`createClient(Deno.env.get('SUPABASE_URL')!, ...)` works without changes.
