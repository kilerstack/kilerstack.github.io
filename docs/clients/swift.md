# Swift client

`Kilerstack` is a Swift package for one kilerstack project. It has auth, REST, storage, functions and realtime.
It needs Foundation only and uses `async`/`await` everywhere.

kilerstack speaks the Supabase API, so the Supabase Swift client also works. Use this package when you want a small client
with no dependencies.

| | |
|---|---|
| Swift | 5.9 or newer. It builds in the Swift 6 language mode without warnings. |
| Platforms | iOS 15, macOS 12, tvOS 15, watchOS 8. Linux is supported by design but not tested yet. |
| Source | `swift/` in the [kilerstack-clients repository](https://github.com/kilerstack/kilerstack-clients) |

## Install

Add the package to `Package.swift`:

```swift
dependencies: [
    .package(url: "https://github.com/kilerstack/kilerstack-clients", from: "0.1.0"),
],
targets: [
    .target(name: "MyApp", dependencies: [.product(name: "Kilerstack", package: "kilerstack-clients")]),
]
```

In Xcode, choose **File > Add Package Dependencies**, and paste `https://github.com/kilerstack/kilerstack-clients`.

## Create a client

```swift
import Kilerstack

let client = try KilerstackClient(
    url: "https://abc123.base.example.com",   // or http://127.0.0.1:8000/p/abc123 on a local server
    key: "<anon key>"
)
```

Make one client for each project. Keep it for the life of the app.

- Use the `anon` key in an app. Row level security decides what it can do.
- Use the `service_role` key only on a server you control. It skips row level security.
- Find both keys in the panel (**Connect**) or with `kilerstack project keys <ref>`.

Every request sends `apikey` and `Authorization: Bearer <token>`. The token is the access token of the signed-in user.
Without a session it is the key.

### Options

```swift
var options = KilerstackClientOptions()
options.autoRefreshToken = true                       // default
options.sessionStorage = KeychainSessionStorage()     // default: memory
options.schema = "public"                             // default schema for from() and rpc()
options.headers = ["x-app-version": "1.4"]
options.requestTimeout = 30
let client = try KilerstackClient(url: url, key: key, options: options)
```

## Auth

### Sign up and sign in

```swift
let result = try await client.auth.signUp(email: "ada@example.com", password: "a-long-password",
                                          data: ["full_name": "Ada"])
// result.session is nil while the project waits for the user to confirm the address.

let session = try await client.auth.signIn(email: "ada@example.com", password: "a-long-password")
print(session.user.id, session.user.email ?? "")
```

Other ways to sign in:

```swift
try await client.auth.signInWithOTP(email: "ada@example.com")                 // a magic link or a code
let s = try await client.auth.verifyOTP(email: "ada@example.com", token: "123456")

try await client.auth.signInWithIdToken(provider: "apple", idToken: appleToken, nonce: nonce)
try await client.auth.signInAnonymously()                                      // the project must allow it

let url = try client.auth.oauthURL(provider: "google", redirectTo: URL(string: "myapp://callback"))
// Open `url` in ASWebAuthenticationSession. Then give the tokens of the redirect to setSession.
try await client.auth.setSession(accessToken: access, refreshToken: refresh)
```

### Session

```swift
let session = try await client.auth.session()   // refreshes the token when it is about to expire
let user = try await client.auth.user()         // reads the user from the server
client.auth.currentSession                      // what is in memory now (may be expired)

try await client.auth.updateUser(UserAttributes(data: ["full_name": "Ada L."]))
try await client.auth.resetPasswordForEmail("ada@example.com", redirectTo: URL(string: "myapp://reset"))
try await client.auth.signOut()
```

The client refreshes the access token 60 seconds before it expires. Two calls at the same time share one refresh.
If the server refuses the refresh token, the client signs the user out. Set `autoRefreshToken = false` in tests.

### React to changes

```swift
for await change in client.auth.authStateChanges {
    switch change.event {
    case .initialSession, .signedIn, .tokenRefreshed, .userUpdated: print("user", change.session?.user.id as Any)
    case .signedOut: print("signed out")
    default: break
    }
}
```

The first value is the session at the time of the call (`initialSession`).

### Where the session lives

By default the session lives in memory. Use the Keychain to keep users signed in:

```swift
options.sessionStorage = KeychainSessionStorage(service: "com.example.myapp")
```

To store it your own way, adopt `SessionStorage`:

```swift
struct FileSessionStorage: SessionStorage {
    func get(_ key: String) -> Data? { /* read */ nil }
    func set(_ key: String, _ value: Data) { /* write */ }
    func remove(_ key: String) { /* delete */ }
}
```

The storage key is `kilerstack.auth.<ref>`, so two projects in one app do not clash.

### Multi-factor authentication (TOTP)

```swift
let factor = try await client.auth.mfa.enroll(friendlyName: "iPhone")
// Show factor.totp.uri as a QR code. The user adds it to an authenticator app.
try await client.auth.mfa.challengeAndVerify(factorId: factor.id, code: "123456")
let level = try await client.auth.mfa.authenticatorAssuranceLevel()   // current: "aal2"
try await client.auth.mfa.unenroll(factorId: factor.id)
```

### Admin calls

These calls need a client with the `service_role` key.

```swift
let admin = try KilerstackClient(url: url, key: serviceRoleKey).auth.admin
let user = try await admin.createUser(AdminUserAttributes(email: "x@example.com", password: "pw", emailConfirm: true))
let page = try await admin.listUsers(page: 1, perPage: 50)
try await admin.updateUserById(user.id, AdminUserAttributes(userMetadata: ["plan": "pro"]))
let link = try await admin.generateLink(type: .magiclink, email: "x@example.com")   // link.emailOTP works without SMTP
try await admin.deleteUser(user.id)
```

### Errors

Every auth call throws `AuthError` with `message`, `status` and `code`:

```swift
do { try await client.auth.signIn(email: email, password: "wrong") }
catch let e as AuthError where e.code == "invalid_credentials" { print("Wrong password") }
```

## REST (PostgREST)

```swift
struct Todo: Codable { var id: Int?; var title: String; var done: Bool? }

// Read
let todos = try await client.from("todos").select().eq("done", false).order("id", ascending: false).limit(20)
    .execute(as: [Todo].self)

// Insert, and get the rows back
let created = try await client.from("todos").insert(Todo(title: "Buy milk")).select().execute(as: [Todo].self)

// Update, upsert, delete
try await client.from("todos").update(["done": true]).eq("id", 1).execute()
try await client.from("todos").upsert(Todo(id: 1, title: "Buy oat milk"), onConflict: "id").execute()
try await client.from("todos").delete().eq("id", 1).execute()
```

Writes return no rows unless you add `.select()`. This saves bandwidth.

**Filters**

`eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `like`, `ilike`, `is`, `in`, `contains`, `containedBy`, `overlaps`, `textSearch`,
`not`, `or`, `match` and `filter`. A filter returns a new builder, so you can keep a base query and reuse it.

```swift
try await client.from("todos").select().in("id", [1, 2, 3]).not("done", "eq", true).execute()
try await client.from("todos").select().or("done.eq.true,title.ilike.%milk%").execute()
try await client.from("todos").select().contains("tags", ["home"]).execute()
try await client.from("posts").select().textSearch("body", query: "cat & dog", config: "english", type: .websearch).execute()
```

**Embedded resources and columns**

```swift
let rows = try await client.from("posts").select("id, title, author:users(id, name)").execute()
```

**Modifiers**

```swift
.order("created_at", ascending: false, nullsFirst: false)
.limit(10)
.range(from: 20, to: 29)            // rows 20 to 29
.single()                           // exactly one row, or PostgrestError PGRST116
.maybeSingle()                      // zero or one row: decode into an optional
.csv()                              // text: response.string
```

**Counts**

```swift
let page = try await client.from("todos").select("id", count: .exact).range(from: 0, to: 9).execute()
print(page.count as Any)            // the total number of rows
let head = try await client.from("todos").select(head: true, count: .exact).execute()   // count only
```

**Functions and schemas**

```swift
struct Args: Encodable { var a: Int; var b: Int }
let sum = try await client.rpc("add_numbers", params: Args(a: 1, b: 2)).execute(as: Int.self)
let other = try await client.schema("billing").from("invoices").select().execute()
```

The project must expose the schema (**Settings > Data API**). Otherwise the server answers `PGRST106`.

**Decoding**

`execute(as:)` decodes with a decoder that reads ISO 8601 dates, with or without fractions. For a free-form body read
`response.json` (a `JSONValue`) or `response.data`.

**Errors**

```swift
do { try await client.from("todos").insert(["done": true]).execute() }
catch let e as PostgrestError { print(e.status, e.code ?? "", e.message, e.details ?? "", e.hint ?? "") }
```

## Storage

```swift
let files = client.storage.from("avatars")

try await files.upload("ada/face.png", data: pngData, options: FileOptions(cacheControl: "3600", upsert: true))
try await files.upload("videos/clip.mp4", fileURL: localURL)          // streams from disk
let bytes = try await files.download("ada/face.png")
let items = try await files.list("ada", options: ListOptions(limit: 50, sortColumn: "name"))
try await files.move(from: "ada/face.png", to: "ada/avatar.png")
try await files.copy(from: "ada/avatar.png", to: "backup/avatar.png")
try await files.remove(["ada/avatar.png"])
```

Without `upsert`, an existing path fails with `StorageError` status 409.

**Buckets**

```swift
try await client.storage.createBucket("avatars", options: BucketOptions(isPublic: true, fileSizeLimit: 5_000_000,
                                                                       allowedMimeTypes: ["image/png", "image/jpeg"]))
let buckets = try await client.storage.listBuckets()
try await client.storage.emptyBucket("avatars")
try await client.storage.deleteBucket("avatars")
```

**URLs**

```swift
let publicURL = try files.publicURL("ada/face.png")                                   // public bucket, no key
let signed = try await files.createSignedURL("ada/face.png", expiresIn: 3600)         // private bucket
let many = try await files.createSignedURLs(["a.png", "b.png"], expiresIn: 600)
let up = try await files.createSignedUploadURL("incoming/file.bin")                   // give up.token to a client
try await files.uploadToSignedURL("incoming/file.bin", token: up.token, data: data)
```

**Image transforms**

kilerstack resizes JPEG, PNG, GIF and WebP images on the fly.

```swift
let small = try files.publicURL("ada/face.png", transform: TransformOptions(width: 200, height: 200, resize: .cover))
let thumb = try await files.download("ada/face.png", transform: TransformOptions(width: 64))
let link = try await files.createSignedURL("ada/face.png", expiresIn: 600, transform: TransformOptions(width: 128))
```

The limits are 1 to 2500 pixels. See [Image transforms](/how-to/image-transforms).

**Resumable uploads (TUS)**

Use them for big files and bad networks. The upload sends chunks and continues after a broken connection.

```swift
let upload = files.resumable("videos/big.mov", options: FileOptions(contentType: "video/quicktime"), chunkSize: 6 * 1024 * 1024)
try await upload.upload(.file(localURL)) { sent, total in print("\(sent)/\(total)") }

// Continue later with the URL of an earlier try:
let location = try await upload.create(total: size)       // keep this URL
try await upload.upload(.file(localURL), resumeFrom: location)
```

A network error is tried again up to three times. The client asks the server where it stopped and continues from there.
See [Resumable uploads](/how-to/resumable-uploads).

**Errors**

`StorageError` has `message`, `status` and `error`.

## Edge Functions

```swift
// JSON in, JSON out
struct In: Encodable { var name: String }
struct Out: Decodable { var message: String }
let out: Out = try await client.functions.invoke("hello", body: In(name: "Ada"))

// Other bodies
let r = try await client.functions.invoke("echo", method: .post, headers: ["x-trace": "1"], body: .text("plain words"))
print(r.status, r.text, r.headers["content-type"] ?? "")
let blob = try await client.functions.invoke("resize", body: .data(imageData, contentType: "image/png"))
```

A status outside 200 to 299 throws `FunctionsError.httpError(status:data:)`. A failure of the gateway or runtime throws
`FunctionsError.relayError`. The call sends the access token of the signed-in user, so `verify_jwt` functions see the user.

## Realtime

Realtime has three parts: broadcast, presence and database changes. Ask for the streams first, then call `subscribe()`.
The server learns what you listen to when you join.

**Keep the streams.** A stream that you do not keep is closed, and its listener is gone.

### Broadcast

```swift
let channel = client.realtime.channel("room-1", options: RealtimeChannelOptions(
    broadcast: BroadcastOptions(acknowledge: true, receiveOwn: false)))
let pings = channel.broadcasts(event: "ping")        // use "*" for every event
try await channel.subscribe()

try await channel.send(event: "ping", payload: ["x": 1, "y": 2])
for await message in pings { print(message.event, message.payload) }
```

With `acknowledge` the `send` call waits for the server. Without it the call returns at once.
You can also send over HTTP, with no socket: `client.realtime.broadcastOverHTTP(topic:event:payload:)`.

### Presence

```swift
let room = client.realtime.channel("lobby", options: RealtimeChannelOptions(presenceKey: "user-1"))
let events = room.presenceChanges()                  // .sync, .join, .leave
try await room.subscribe()
try await room.track(["name": "Ada", "status": "online"])

for await event in events {
    if case .sync = event { print(room.presenceState.keys) }
}
try await room.untrack()
```

`presenceState` maps each key to the list of its entries. Asking for `presenceChanges()` or setting `presenceKey` turns presence on for the channel.

### Database changes

```swift
struct Row: Decodable { var id: Int; var title: String }

let channel = client.realtime.channel("todos-feed")
let inserts = channel.postgresChanges(.insert, schema: "public", table: "todos")
let one = channel.postgresChanges(.all, schema: "public", table: "todos", filter: "id=eq.7")
try await channel.subscribe()

for await change in inserts {
    let row = try change.decodeRecord(Row.self)
    print(change.type, row)
}
```

- The table must be in the `supabase_realtime` publication. See [Realtime](/how-to/realtime).
- A filter follows PostgREST: `"id=eq.7"`. A `DELETE` event carries the key columns only, so a filter on another column does not match it.
- With row level security on, Realtime checks the live row. A row that you change and delete within milliseconds can lose its events.

### Private channels

```swift
let secret = client.realtime.channel("room-private", options: RealtimeChannelOptions(isPrivate: true))
do { try await secret.subscribe() } catch RealtimeError.joinFailed(let reason) { print(reason) }
```

A private channel needs a policy on `realtime.messages` and a signed-in user.

### Connection

- The client sends a heartbeat every 25 seconds. If a heartbeat gets no answer, it closes the socket and reconnects.
- After a reconnect it joins every channel again and tracks the presence state again. Reconnect waits 1, 2, 5, then 10 seconds.
- The socket follows the user: after sign-in, sign-out or a token refresh the client calls `realtime.setAuth`.
- The socket closes when the last channel leaves. Call `await client.realtime.removeAllChannels()` when the app is done.
- Watch a channel with `for await status in channel.statusChanges`.

```swift
var options = KilerstackClientOptions()
options.realtime.heartbeatInterval = 25
options.realtime.timeout = 10
options.realtime.reconnectDelays = [1, 2, 5, 10]
```

## Test your code

Inject a transport to answer requests without a server:

```swift
struct Stub: HTTPTransport {
    func send(_ request: URLRequest, bodyFile: URL?) async throws -> (Data, HTTPURLResponse) {
        let body = Data(#"[{"id":1,"title":"x"}]"#.utf8)
        return (body, HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
}
var options = KilerstackClientOptions()
options.transport = Stub()
options.autoRefreshToken = false
let client = try KilerstackClient(url: "http://localhost:8000/p/test", key: "anon", options: options)
```

For Realtime, set `options.realtime.connector` to your own `WebSocketConnector`.

The package has two test suites:

```sh
swift test                                   # unit tests, no server needed
eval "$(Scripts/integration-server.sh up)"   # start a local server and export its settings
swift test                                   # the integration tests run against it too
Scripts/integration-server.sh down
```

The script needs Docker and Go, and builds the server from the repository. The integration tests skip themselves when
`KILERSTACK_TEST_URL`, `KILERSTACK_TEST_ANON_KEY` and `KILERSTACK_TEST_SERVICE_KEY` are not set.

## Things to know

- **No shared cache.** The default transport has no URL cache. A cache keyed by URL could serve the private file of one user to
  another. If you pass your own `URLSession`, turn the cache off for authenticated calls.
- **Sign-up limits.** The gateway limits sign-ups and mails to 10 a minute for each IP and project, and password grants to 30.
  A test suite that creates many users should use `auth.admin.createUser`.
- **Dates.** The decoder reads ISO 8601 dates. Postgres `timestamptz` values arrive in that form.
- **Thread safety.** Every public type is `Sendable`. You can share one client between tasks.

## Not implemented

- PKCE and `exchangeCodeForSession`. Use `oauthURL` and `setSession` with the implicit flow.
- SSO with SAML, Web3 sign-in, identity linking and `reauthenticate`.
- Phone MFA. TOTP works.
- Binary Realtime frames. The client speaks the JSON protocol version 1.0.0 of the server.
- S3 protocol access to Storage. kilerstack does not support it.
- Linux has not been run. The code uses `FoundationNetworking` where needed.
