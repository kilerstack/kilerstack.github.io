# TypeScript client

`@kilerstack/client` is a client for one project. It covers auth, REST, storage, Edge Functions and realtime.
It runs on Node 20 or newer and in current browsers. It has no runtime dependency.

The Supabase clients also work with kilerstack. See [Connect client libraries](/how-to/connect-clients).

## Install

The package is not on npm yet. Build it from a clone of the repository:

```sh
git clone https://github.com/kilerstack/kilerstack-clients
cd kilerstack-clients/typescript
npm install && npm run build
npm pack                                  # creates kilerstack-client-0.1.0.tgz
npm install ./kilerstack-client-0.1.0.tgz # in your project
```

The package has an ESM build and a CommonJS build.

## Create a client

```ts
import { createClient } from '@kilerstack/client'

const ks = createClient('https://<ref>.base.example.com', '<anon key>')
```

Use the project URL without a suffix. The path form `http://<server>/p/<ref>` works as well.
Find the URL and the keys in [Keys and URLs](/how-to/keys-and-urls).

Every call returns `{ data, error }`. A call does not throw. Check `error`.

```ts
const { data, error } = await ks.from('todos').select()
if (error) console.error(error.code, error.message)
```

Call `await ks.close()` when you finish. It stops the timers and closes the socket.

### Options

| Option | Default | Meaning |
|---|---|---|
| `auth.autoRefreshToken` | `true` | Refresh the access token before it expires. |
| `auth.persistSession` | `true` | Keep the session in `auth.storage`. |
| `auth.storage` | `localStorage` in a browser, memory elsewhere | An object with `getItem`, `setItem` and `removeItem`. |
| `auth.storageKey` | `kilerstack.auth.token` | The key inside the storage. |
| `db.schema` | `public` | The schema for REST calls. |
| `headers` | none | Extra headers on every request. |
| `fetch` | global `fetch` | Your own `fetch`. |
| `timeoutMs` | none | Abort a request after this time. |
| `realtime.transport` | global `WebSocket` | A WebSocket class. |
| `realtime.heartbeatIntervalMs` | `25000` | The heartbeat period. |
| `realtime.timeoutMs` | `10000` | The wait for a join reply. |
| `realtime.reconnectDelaysMs` | `[1000, 2000, 5000, 10000]` | The delay before each reconnect. The last value repeats. |

## Auth

```ts
await ks.auth.signUp({ email, password, options: { data: { name: 'Ada' } } })
await ks.auth.signInWithPassword({ email, password })
await ks.auth.signInWithOtp({ email })
await ks.auth.verifyOtp({ email, token: '123456', type: 'email' })
await ks.auth.signInAnonymously()
await ks.auth.updateUser({ data: { theme: 'dark' } })
await ks.auth.resetPasswordForEmail(email, { redirectTo: 'https://app.example.com/reset' })
const { data: { session } } = await ks.auth.getSession()
await ks.auth.signOut()
```

A new project has no SMTP. Sign-up then confirms the address at once and returns a session.
With SMTP and **Confirm email** on, `signUp` returns the user and `session: null`. See [SMTP and emails](/how-to/smtp-and-emails).

### Events

```ts
const { data: { subscription } } = ks.auth.onAuthStateChange((event, session) => {
  // INITIAL_SESSION, SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, USER_UPDATED
})
subscription.unsubscribe()
```

### OAuth

`signInWithOAuth` builds the URL. It does not open a browser. Open `data.url` yourself.

```ts
const { data } = ks.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: 'myapp://callback' } })
window.location.assign(data.url)
```

Register `<project url>/auth/v1/callback` at the provider. Add your `redirectTo` to the redirect URLs.
See [Configure sign-in providers](/how-to/configure-providers) and [Redirect URLs](/how-to/redirect-urls).
After the redirect, read the tokens from the URL:

```ts
await ks.auth.setSessionFromUrl(window.location.href)
```

### Session storage

The default storage is `localStorage` in a browser and memory in Node.
Pass your own storage for React Native or a server:

```ts
import AsyncStorage from '@react-native-async-storage/async-storage'

const ks = createClient(url, key, { auth: { storage: AsyncStorage } })
```

The storage may return promises. The client reads the stored session on the first call.

### Refresh

The client refreshes the access token one minute before it expires.
A refresh that the server refuses (revoked or reused token) ends the session and sends `SIGNED_OUT`.
A refresh that fails on the network keeps the session.
Set `auth.autoRefreshToken: false` in tests. `getSession()` still refreshes an expired token.

### Multi-factor authentication

```ts
const { data } = await ks.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'phone' })
// show data.totp.qr_code (an SVG data URL) or data.totp.secret
await ks.auth.mfa.challengeAndVerify({ factorId: data.id, code: '123456' })
const aal = await ks.auth.mfa.getAuthenticatorAssuranceLevel()   // currentLevel: 'aal2'
```

kilerstack does not force MFA. Add a policy on `auth.jwt()->>'aal'` to require it. See [Security settings](/how-to/security-settings).

### Admin

Admin calls need the service_role key. Use them on a server only.

```ts
const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false } })

await admin.auth.admin.createUser({ email, password, email_confirm: true })
await admin.auth.admin.listUsers({ page: 1, perPage: 50 })     // data.total from x-total-count
await admin.auth.admin.getUserById(id)
await admin.auth.admin.updateUserById(id, { user_metadata: { plan: 'pro' } })
await admin.auth.admin.generateLink({ type: 'magiclink', email })
await admin.auth.admin.deleteUser(id)
```

## REST

```ts
await ks.from('todos').insert({ title: 'Write docs' })
const { data } = await ks.from('todos').insert([{ title: 'a' }, { title: 'b' }]).select()
await ks.from('todos').upsert({ id: 1, title: 'x' }, { onConflict: 'id' })
await ks.from('todos').update({ done: true }).eq('id', 1)
await ks.from('todos').delete().eq('id', 1)
```

`insert`, `update`, `upsert` and `delete` return no rows. Add `.select()` to get them.

```ts
const { data, count } = await ks
  .from('todos')
  .select('id, title, owner:profiles(name)', { count: 'exact' })
  .eq('done', false)
  .ilike('title', '%docs%')
  .order('id', { ascending: false })
  .range(0, 9)
```

| Group | Methods |
|---|---|
| Filters | `eq neq gt gte lt lte like ilike is in contains containedBy overlaps rangeGt rangeGte rangeLt rangeLte rangeAdjacent textSearch not or match filter` |
| Modifiers | `order limit range single maybeSingle csv returns abortSignal throwOnError setHeader` |

- `single()` returns one row. Zero or many rows give an error with code `PGRST116`.
- `maybeSingle()` returns one row or `null`. Many rows give `PGRST116`.
- `csv()` returns text.
- `select('*', { count: 'exact', head: true })` sends `HEAD` and returns only `count`. Other count values: `planned`, `estimated`.
- `rpc('fn', args)` sends `POST`. `{ get: true }` sends `GET` for stable functions. `{ head: true }` sends `HEAD`.
- `schema('name')` changes the schema for one query. Expose the schema first in the Data API settings.

Give a table a row type:

```ts
interface Todo { id: number; title: string; done: boolean }
const { data } = await ks.from<Todo>('todos').select()
```

### Errors

`error` is a `PostgrestError` with `message`, `details`, `hint` and `code`.
`code` is a PostgREST code such as `PGRST116` or a Postgres code such as `42501` (RLS refused the write).
A network failure gives `code: ''` and `status: 0`. Add `.throwOnError()` to throw instead.

## Storage

```ts
await ks.storage.createBucket('photos', { public: false, fileSizeLimit: '5MB', allowedMimeTypes: ['image/png'] })
const photos = ks.storage.from('photos')

await photos.upload('me/a.png', file, { contentType: 'image/png', upsert: true })
const { data: blob } = await photos.download('me/a.png')
await photos.list('me', { limit: 20, sortBy: { column: 'name', order: 'asc' } })
await photos.move('me/a.png', 'me/b.png')
await photos.copy('me/b.png', 'me/c.png')
await photos.remove(['me/b.png'])
await photos.exists('me/c.png')            // data: true | false
```

`upload` accepts a string, `Blob`, `File`, `ArrayBuffer`, typed array, `ReadableStream` or `FormData`.
A second `upload` to the same path fails unless you pass `upsert: true`.

### URLs

```ts
photos.getPublicUrl('me/a.png').data.publicUrl                    // public bucket, no request
await photos.createSignedUrl('me/a.png', 60)                      // valid 60 seconds
await photos.createSignedUrls(['me/a.png', 'me/c.png'], 60)
```

### Signed uploads

The owner creates a URL and a token. A client without a session uploads with them.

```ts
const { data: up } = await photos.createSignedUploadUrl('me/new.png')
await createClient(url, anonKey).storage.from('photos').uploadToSignedUrl('me/new.png', up.token, file)
```

### Image transforms

```ts
photos.getPublicUrl('me/a.png', { transform: { width: 100, height: 100, resize: 'cover' } })
await photos.download('me/a.png', { transform: { width: 200, quality: 80 } })
await photos.createSignedUrl('me/a.png', 60, { transform: { width: 400 } })
```

`resize` is `cover`, `contain` or `fill`. kilerstack keeps the source format, so `format` accepts only `'origin'`.
See [Image transforms](/how-to/image-transforms).

### Resumable upload

```ts
await photos.resumableUpload('videos/big.mp4', bigFile, {
  chunkSize: 6 * 1024 * 1024,
  onProgress: (sent, total) => console.log(sent, total),
})
```

The method uses the TUS 1.0.0 protocol. It sends the file in chunks.
A chunk that fails on the network or with a 5xx answer is retried from the offset the server reports.
A 4xx answer stops the upload. See [Resumable uploads](/how-to/resumable-uploads).

## Functions

```ts
const { data, error } = await ks.functions.invoke('hello', { body: { name: 'Ada' } })
```

Options: `method`, `headers`, `body`, `path` (appended to the function URL) and `signal`.
An object body is sent as JSON. A string, `Blob`, typed array or `FormData` is sent as is.
The answer is parsed by content type: JSON gives an object, `text/*` a string, `application/octet-stream` a `Blob`.

| Error | When |
|---|---|
| `FunctionsHttpError` | The status is outside 200-299. The `Response` is in `error.context`. |
| `FunctionsRelayError` | The gateway could not reach the function (`x-relay-error`). |
| `FunctionsFetchError` | The request did not reach the server. |

The client sends the session token, so the function sees the signed-in user. See [Deploy an Edge Function](/how-to/deploy-functions).

## Realtime

```ts
const room = ks.channel('room-1', { broadcast: { self: true, ack: true }, presence: { key: 'ada' } })
  .on('broadcast', { event: 'cursor' }, ({ payload }) => console.log(payload))
  .on('presence', { event: 'sync' }, () => console.log(room.presenceState()))
  .on('postgres_changes', { event: '*', schema: 'public', table: 'todos' }, (p) => console.log(p.eventType, p.new, p.old))
  .subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await room.send({ type: 'broadcast', event: 'cursor', payload: { x: 1, y: 2 } })
      await room.track({ name: 'Ada' })
    }
  })

await ks.removeChannel(room)
```

The status callback gets `SUBSCRIBED`, `CHANNEL_ERROR`, `TIMED_OUT` or `CLOSED`.
`CHANNEL_ERROR` carries an `Error` with the server reason, for example an expired token or a missing policy.

- **Broadcast:** `send` returns `'ok'`, `'error'` or `'timed out'`. With `ack: true` it waits for the server.
  On a channel that is not joined, `send` uses `POST /realtime/v1/api/broadcast`.
- **Presence:** `track(payload)` shares your state. `untrack()` removes it. `presenceState()` returns `{ key: [{ presence_ref, ...payload }] }`.
  Presence listeners are `sync`, `join` and `leave`.
- **Database changes:** add `postgres_changes` listeners before `subscribe()`.
  The table must be in the `supabase_realtime` publication. See [Realtime](/how-to/realtime).
  The callback gets `{ schema, table, commit_timestamp, eventType, new, old, errors }`.
  The old record of an `UPDATE` or `DELETE` has the primary key only, unless the table has `replica identity full`.
- **Private channels:** `{ private: true }` checks the policies on `realtime.messages`. Sign in first.
- **Tokens:** the client gives Realtime the session token and renews it after each refresh. Call `ks.realtime.setAuth(token)` for a token you manage yourself.
- **Reconnect:** a dropped connection reconnects with the delays in `realtime.reconnectDelaysMs`. Channels join again and `CHANNEL_ERROR` then `SUBSCRIBED` reach the status callback.
  The heartbeat detects a dead link: a heartbeat with no answer closes the socket.

Node 20 has no global `WebSocket`. Install `ws` and pass it:

```ts
import WebSocket from 'ws'

const ks = createClient(url, key, { realtime: { transport: WebSocket as never } })
```

## Errors

| Class | Module | Fields |
|---|---|---|
| `AuthError` | auth | `message`, `status`, `code` (for example `invalid_credentials`) |
| `PostgrestError` | REST | `message`, `details`, `hint`, `code` |
| `StorageError` | storage | `message`, `status`, `code` |
| `FunctionsHttpError`, `FunctionsRelayError`, `FunctionsFetchError` | functions | `status`, `context` |

All classes are exported. Use `instanceof` to tell them apart.

## Test your code

Pass a `fetch` that returns what you need. No server is needed.

```ts
const ks = createClient('http://kilerstack.test/p/abc', 'key', {
  auth: { autoRefreshToken: false, persistSession: false },
  fetch: async (url, init) => new Response(JSON.stringify([{ id: 1 }]), { headers: { 'content-type': 'application/json' } }),
})
```

For tests against a real server, start one with [Getting started](/guide/getting-started) and create a project for the test run.
The package tests do this: `npm run test:integration` in `typescript/` needs `KS_ADMIN_PASSWORD` (and `KS_ORIGIN`, `KS_BIN`).

## Limits

- The package is not on npm yet.
- Realtime uses protocol 1.0.0 with JSON frames. Binary broadcast is not supported.
- Not implemented: `getClaims`, passkeys, SAML, `reauthenticate`, typed results from the database schema.
- `signInWithOAuth` returns the URL. Your app opens it.
- Image transforms keep the source format. Format conversion is not available on the server.
