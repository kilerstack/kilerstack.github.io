# Kotlin client

A Kotlin library for kilerstack projects: auth, REST, storage, functions and realtime.
It uses coroutines, `Flow` and kotlinx.serialization.

The supabase clients also work with kilerstack. Use this library when you want a small client that follows what
kilerstack does, with typed errors.

::: warning Status
Version 0.1.0. The API can change before 1.0. The library runs on the JVM 17.
It uses no Android API, but kilerstack has not tested it on an Android device.
:::

## Install

The library is not on Maven Central yet. Build it from the kilerstack-clients repository.

1. Clone the repository: `git clone https://github.com/kilerstack/kilerstack-clients`.
2. Go to `kotlin/`.
3. Run `./gradlew publishToMavenLocal`.

Then add it to your app:

```kotlin
// build.gradle.kts
plugins { kotlin("plugin.serialization") version "2.2.21" }   // for your own @Serializable classes
repositories { mavenLocal(); mavenCentral() }
dependencies { implementation("io.kilerstack:client:0.1.0") }
```

The library needs these three libraries. Gradle adds them for you.

| Library | Why |
|---|---|
| OkHttp 4.12 | HTTP and WebSocket. It runs on the JVM and on Android, and a coroutine can cancel its calls. |
| kotlinx.serialization 1.9 | JSON with compile-time serializers. No reflection, so R8 needs no extra rules. |
| kotlinx.coroutines 1.10 | `suspend` functions, `Flow`, cancellation and timeouts. |

## Create a client

```kotlin
import io.kilerstack.client.*

val client = createKilerstackClient("http://127.0.0.1:8000/p/<ref>", "<anon key>")
```

The URL is the project URL: `http://<server>/p/<ref>` or `https://<ref>.<base domain>`.
See [Keys and URLs](/how-to/keys-and-urls). The key is the anon key. Never put the service_role key into an app.

Every request carries `apikey` and `Authorization: Bearer <token>`. The token is the access token of the session.
When nobody is signed in, it is the key.

Call `client.close()` when you are done. It stops the token refresh and closes the realtime socket.

### Settings

```kotlin
val client = createKilerstackClient(url, key) {
    autoRefreshToken = true                  // default
    refreshMargin = 60.seconds               // start the refresh this long before the token ends
    requestTimeout = 30.seconds              // one request; storage transfers have no limit
    sessionStorage = MySessionStorage()      // default: memory
    httpClient = myOkHttpClient              // share a pool, add interceptors, pin certificates
    headers["x-app-version"] = "1.4.0"
    realtime { heartbeatInterval = 25.seconds; reconnectMax = 10.seconds }
}
```

| Setting | Default | Meaning |
|---|---|---|
| `autoRefreshToken` | `true` | Refresh the access token before it ends. Turn it off in tests. |
| `refreshMargin` | 60 s | The refresh starts this long before the token ends. |
| `requestTimeout` | 30 s | Total time of one request. Zero means no limit. |
| `sessionStorage` | memory | Where the session lives. |
| `defaultSchema` | `public` | Schema of `from()` and `rpc()`. |
| `httpClient` | new `OkHttpClient` | Your own client. The library adds its own timeouts on a copy. |
| `headers` | none | Extra headers. They never replace `apikey` and `Authorization`. |
| `json` | lenient, ignores unknown keys | Settings to decode answers. |
| `coroutineContext` | `Dispatchers.Default` | Context of the token refresh and the realtime socket. |

## Auth

```kotlin
// Sign up. The session is null when the server wants the address confirmed first.
val up = client.auth.signUpWith(email = "me@example.com", password = "a-long-password")

// Sign in
val session = client.auth.signInWithPassword(email = "me@example.com", password = "a-long-password")

client.auth.currentUser?.email          // the user of the session, no network
client.auth.getUser()                   // ask the server
client.auth.updateUser(data = buildJsonObject { put("name", "Ada") })
client.auth.signOut()                   // the local session ends in every case
```

| Function | What it does |
|---|---|
| `signUpWith(email / phone, password, data, redirectTo)` | Create a user. |
| `signInWithPassword(email / phone, password)` | Sign in. |
| `signInWithOtp(email / phone, createUser, redirectTo)` | Send a magic link or a code. |
| `verifyOtp(type, token, email / phone)` | Check the code and sign in. `type` is an `OtpType`. |
| `signInAnonymously()` | Make a user without email. The server must allow it. |
| `oauthUrl(provider, redirectTo, scopes)` | Build the URL that starts an OAuth sign-in. |
| `signInWithRedirectUrl(url)` | Finish an OAuth or magic-link sign-in from the URL you came back to. |
| `currentSession()` | The session. It reads the storage and refreshes an old token. |
| `refreshSession()` | Get a new access token now. |
| `setSession(accessToken, refreshToken)` | Use tokens from elsewhere. |
| `getUser()`, `updateUser(...)` | Read and change the signed-in user. |
| `resetPasswordForEmail(email, redirectTo)` | Send the reset mail. |
| `resend(type, email / phone)` | Send a confirmation again. |
| `signOut(scope)` | `Global`, `Local` or `Others`. |

### OAuth

The library builds the URL. You open it in a browser. The server cannot use PKCE yet, so the browser comes back
with the tokens in the URL fragment.

```kotlin
val url = client.auth.oauthUrl("google", redirectTo = "myapp://auth")
// Open url in a browser (Custom Tabs on Android). When the app gets "myapp://auth#access_token=...":
val session = client.auth.signInWithRedirectUrl(redirectUrl)
```

Add the redirect URL to the allow list first. See [Redirect URLs](/how-to/redirect-urls).

### Events and refresh

```kotlin
client.auth.events.collect { e ->
    when (e) {
        is AuthEvent.SignedIn -> println("in ${e.session.user?.id}")
        AuthEvent.SignedOut -> println("out")
        is AuthEvent.TokenRefreshed -> Unit
        is AuthEvent.UserUpdated -> Unit
    }
}
client.auth.sessionFlow   // StateFlow<Session?>
```

With `autoRefreshToken`, a background job refreshes the token `refreshMargin` before it ends.
A request with a token that ends in less than 10 seconds refreshes it first. Parallel requests refresh once.
When the server refuses the refresh token, the session ends and you get `AuthEvent.SignedOut`.
On a network error the session stays and the job tries again every 5 seconds.

### Session storage

The session is stored as JSON text. Plug your own storage in to keep the session between app starts.

```kotlin
class PrefsStorage(private val prefs: SharedPreferences) : SessionStorage {
    override suspend fun load() = prefs.getString("session", null)
    override suspend fun save(value: String) { prefs.edit().putString("session", value).apply() }
    override suspend fun remove() { prefs.edit().remove("session").apply() }
}
```

On Android, pass `EncryptedSharedPreferences` to it. The session holds a refresh token, which is a secret.
`Session.toString()` hides the tokens.

### Two-factor (TOTP)

```kotlin
val enrollment = client.auth.mfa.enroll(friendlyName = "phone")   // show enrollment.qrCode or enrollment.secret
client.auth.mfa.challengeAndVerify(enrollment.id, codeFromTheApp) // the session becomes aal2
client.auth.mfa.getAuthenticatorAssuranceLevel()                  // current = "aal2"
client.auth.mfa.unenroll(enrollment.id)
```

### Admin

Use the admin functions on a server with the service_role key. The anon key gets `401` or `403`.

```kotlin
val admin = createKilerstackClient(url, serviceRoleKey)
val user = admin.auth.admin.createUser(AdminUserAttributes(email = "a@b.c", password = "…", emailConfirm = true))
admin.auth.admin.listUsers(page = 1, perPage = 50)      // AdminUserList(users, total, nextPage)
admin.auth.admin.updateUserById(user.id, AdminUserAttributes(userMetadata = buildJsonObject { put("k", "v") }))
admin.auth.admin.generateLink(LinkType.Magiclink, "a@b.c")   // actionLink, emailOtp, hashedToken
admin.auth.admin.deleteUser(user.id)
```

Admin calls use the project key as bearer, also when a user is signed in.
The gateway does not limit a service_role caller, so tests can create users with it.

## REST

```kotlin
@Serializable data class Todo(val id: Long? = null, val title: String, val done: Boolean = false)

// Read
val open = client.from("todos").select().eq("done", false).order("id").limit(20).decodeList<Todo>()
val one = client.from("todos").select().eq("id", 1).decodeSingle<Todo>()          // PGRST116 if not exactly one row
val maybe = client.from("todos").select().eq("id", 1).decodeSingleOrNull<Todo>()  // null for no row

// Write
client.from("todos").insert(Todo(title = "write docs")).execute()
val saved = client.from("todos").insert(Todo(title = "x")).select().decodeSingle<Todo>()
client.from("todos").update(buildJsonObject { put("done", true) }).eq("id", 1).execute()
client.from("todos").upsert(Todo(id = 1, title = "x"), onConflict = "id").execute()
client.from("todos").delete().eq("id", 1).execute()

// Call a function
val sum = client.rpc("add_numbers", buildJsonObject { put("a", 2); put("b", 3) }).decodeAs<Int>()
```

A query is a builder. Build it, then run it once with `execute()` or a `decode*` function.

| Group | Functions |
|---|---|
| Filters | `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `like`, `ilike`, `isNull`, `isNotNull`, `isFilter`, `inList`, `contains`, `containedBy`, `overlaps`, `textSearch`, `match`, `not`, `or`, `and`, `filter` |
| Range filters | `rangeGt`, `rangeGte`, `rangeLt`, `rangeLte`, `rangeAdjacent` |
| Modifiers | `order`, `limit`, `range`, `select`, `single`, `maybeSingle`, `csv`, `count`, `header` |
| Run | `execute()` gives a `PostgrestResponse` with `status`, `body`, `count`, `headers`. `decodeList`, `decodeSingle`, `decodeSingleOrNull` and `decodeAs` decode the body. |

Details:

- **Embedded resources:** `select("id, name, books(id, title)")`. Use `order("title", referencedTable = "books")` for the inner list.
- **Count:** `select(count = Count.Exact)`, then read `execute().count`. With `head = true` the call returns the count only.
- **Other schema:** `client.schema("app").from("t")`. Expose the schema in the Data API settings first.
- **`rpc` with GET:** `rpc("fn", params, get = true)` sends the params in the URL.
- **CSV:** `select().csv().execute().body`.
- **Typed bodies:** a typed value sends every property that is not `null`, also a property with a default value.
  Give a column that the database fills (an `id`, a timestamp) the default `null`: `val id: Long? = null`.
  To set a column to `NULL` in an update, send a `JsonObject` with `JsonNull`.

## Storage

```kotlin
val files = client.storage.from("avatars")

files.upload("ada/face.png", bytes, UploadOptions(contentType = "image/png", upsert = true))
files.upload("ada/big.mp4", File("big.mp4"))                      // streams from disk
files.upload("ada/log.txt", length = 5L) { ByteArrayInputStream(data) }   // streams from any source
val bytes = files.download("ada/face.png")
files.downloadTo("ada/face.png", File("face.png"))                // streams to disk, no partial file on error
files.list("ada", ListOptions(limit = 20, sortBy = "name"))
files.move("ada/face.png", "ada/old.png")
files.copy("ada/old.png", "backup/old.png")
files.remove(listOf("ada/old.png"))
files.exists("ada/face.png")
```

Buckets:

```kotlin
client.storage.createBucket("avatars", public = true, fileSizeLimit = 5_000_000, allowedMimeTypes = listOf("image/png"))
client.storage.listBuckets()
client.storage.updateBucket("avatars", public = false)
client.storage.emptyBucket("avatars")
client.storage.deleteBucket("avatars")
```

URLs:

```kotlin
files.publicUrl("ada/face.png")                                  // no request; public bucket
files.createSignedUrl("ada/face.png", expiresInSeconds = 3600)   // private bucket
files.createSignedUrls(listOf("a.png", "b.png"), 3600)
val up = files.createSignedUploadUrl("ada/new.png")              // needs INSERT rights
anonClient.storage.from("avatars").uploadToSignedUrl("ada/new.png", up.token, bytes)
```

### Image transforms

```kotlin
val t = ImageTransform(width = 200, height = 200, resize = ResizeMode.Cover, quality = 70)
files.publicUrl("ada/face.png", transform = t)
files.createSignedUrl("ada/face.png", 3600, transform = t)
files.download("ada/face.png", transform = t)
```

kilerstack keeps the source format: `format` accepts only `origin`. `quality` applies to JPEG only.
The server never makes an image larger than the source. See [Image transforms](/how-to/image-transforms).

### Resumable uploads (TUS)

```kotlin
val result = files.uploadResumable("videos/big.mp4", File("big.mp4"), chunkSize = 6 * 1024 * 1024) { sent, total ->
    println("$sent / $total")
}
// Keep result.uploadUrl. After a restart of the app, continue from where the server stopped:
files.uploadResumable("videos/big.mp4", File("big.mp4"), resumeUrl = savedUrl)
```

After a network error or a `5xx` the upload asks the server for its offset and goes on, up to 5 times.
An upload expires on the server after 24 hours. See [Resumable uploads](/how-to/resumable-uploads).

## Functions

```kotlin
val reply = client.functions.invoke("hello", buildJsonObject { put("name", "Ada") })
reply.status
reply.text
reply.decode<Greeting>()
```

The type of the body sets `Content-Type`: a `JsonElement` is JSON, a `String` is `text/plain`, a `ByteArray` is
`application/octet-stream`, `null` sends no body. Pass your own `Content-Type` in `headers` to change it.
`invokeJson(name, typedBody)` encodes a typed body. Use `method = "GET"` for a GET.

A status outside 200..299 raises `FunctionsHttpException` (with `status` and `body`).
A refusal by the platform (header `x-relay-error`) raises `FunctionsRelayException`.

## Realtime

The library speaks Phoenix channels (serializer 1.0.0, JSON text frames) over a WebSocket.
It connects on the first `subscribe()`, sends a heartbeat, reconnects with backoff, and joins every channel again.
It also sends a new access token to the channels when the session changes.

```kotlin
val channel = client.realtime.channel("room") {
    receiveOwnBroadcasts = true
    acknowledgeBroadcasts = true
    presenceKey = "ada"
}

// Add the bindings first. Collect the flows before the events arrive.
val inserts = channel.postgresChanges(PostgresEvent.Insert, schema = "public", table = "messages", filter = "room_id=eq.7")
val pings = channel.broadcastFlow("ping")
val presence = channel.presenceChanges()

val job = launch(start = CoroutineStart.UNDISPATCHED) { inserts.collect { println(it.decodeRecord<Message>()) } }
channel.subscribe()                                    // returns when the server confirmed; throws after 10 s

channel.broadcast("ping", buildJsonObject { put("n", 1) })
channel.track(buildJsonObject { put("name", "Ada") })
channel.presenceState()                                // Map<key, List<JsonObject>>
channel.untrack()
client.realtime.removeChannel(channel)
```

| Item | Meaning |
|---|---|
| `postgresChanges(event, schema, table, filter)` | A `Flow<PostgresChange>` with `type`, `record`, `oldRecord`, `columns`, `commitTimestamp`. |
| `broadcastFlow(event)` | A `Flow<BroadcastMessage>`. `"*"` takes every event. |
| `presenceChanges()` | A `Flow<PresenceChange>` with `joins` and `leaves`. The first value is the state you joined into. |
| `status` | `StateFlow<ChannelStatus>`: `Unsubscribed`, `Subscribing`, `Subscribed`, `Unsubscribing`. |
| `errors` | `SharedFlow<RealtimeException>`: bad token, policy refusal, rate limit. |
| `client.realtime.status` | `StateFlow<SocketStatus>`. |
| `client.realtime.setAuth(token)` | Use this token on the socket. Without a token, it uses the session token. |

Rules:

- **Order:** call `postgresChanges`, `broadcastFlow` and `presenceChanges` before `subscribe()`. After it they throw `IllegalStateException`.
- **Hot flows:** a flow does not replay. Start the collector first. A slow collector loses the oldest events when 256 wait.
- **Database changes:** the table must be in the `supabase_realtime` publication. `oldRecord` holds only the key columns unless the table has `REPLICA IDENTITY FULL`.
- **Cold start:** right after `SUBSCRIBED`, a new realtime tenant can miss the first rows. This is the same on Supabase cloud.
  Write a probe row until the first event arrives if your test needs it.
- **Refused join:** `subscribe()` retries a refused join with backoff until the timeout ends, then throws `RealtimeException` with the reason from the server (for example `MalformedJWT: ...`).
- **Closed by the server:** after `phx_close` (for example a bad token) the channel stays closed. Subscribe again with a good token.
- **Private channels:** `private = true` makes the server check the policies on `realtime.messages`.

## Errors

Every error is a `KilerstackException`.

| Exception | When |
|---|---|
| `NetworkException` | No answer: DNS, connect, TLS, timeout. |
| `AuthException` | `/auth/v1` refused. Has `status` and `code` (for example `invalid_credentials`). |
| `AuthSessionMissingException` | The call needs a session and there is none. |
| `PostgrestException` | `/rest/v1` refused. Has `status`, `code` (Postgres or `PGRSTxxx`), `details`, `hint`. |
| `StorageException` | `/storage/v1` refused. Has `status` and `error`. |
| `FunctionsHttpException` | The function answered with a status outside 200..299. |
| `FunctionsRelayException` | The platform refused the call. |
| `RealtimeException` | Socket or channel error. |

`HttpRequestException` is the base of the five HTTP errors. Its `body` holds the raw answer.
The body can hold user data, so do not log it without care.

```kotlin
try {
    client.from("todos").insert(Todo(title = "x")).execute()
} catch (e: PostgrestException) {
    if (e.code == "42501") println("Row level security refused the write")
}
```

A cancelled coroutine cancels the HTTP call.

## Testing your code

- Turn `autoRefreshToken` off so no background job runs.
- Use a `MemorySessionStorage` that you fill with a known session.
- Pass an `OkHttpClient` with an interceptor, or point the client at OkHttp's `MockWebServer`.
- Call `client.close()` at the end of every test.

For tests against a real server, the gateway limits the anon key to 10 sign-ups per minute per IP.
Create test users with the admin API and the service_role key instead. See [Security settings](/how-to/security-settings).

The library has 76 unit tests (MockWebServer, including a fake Phoenix server) and 36 integration tests.
Run them from `kotlin/`:

```sh
./gradlew test             # unit tests
scripts/it.sh              # integration tests: starts a server, makes a project, runs, cleans up
```

## Limits

Not implemented in 0.1.0:

- PKCE and `signInWithIdToken`. Use `oauthUrl` and `signInWithRedirectUrl`.
- Identity linking, re-authentication and SAML.
- Realtime serializer 2.0.0 (binary broadcasts), broadcast over HTTP and broadcast replay.
- Kotlin Multiplatform targets. The code keeps OkHttp in `internal` classes, so a port is possible.
- Storage: no S3 protocol, no TUS extensions (kilerstack does not implement them either).
- Not tested: an Android device, private realtime channels, SMS sign-in.
