# Go client

The Go client talks to one kilerstack project: Auth, the Data API, Storage, Edge Functions and Realtime.
It follows the shape of `supabase-js`. It has no dependency outside the Go standard library.

The Supabase client libraries also work with kilerstack. Use this client when you want a typed Go library
with nothing else to install.

- Go 1.22 or newer.
- Every call takes a `context.Context`.
- Source: [`go/`](https://github.com/kilerstack/kilerstack-clients/tree/main/go) in the kilerstack-clients repository.

## Install

Releases use tags like `go/v0.1.0`. Get the module:

```sh
go get github.com/kilerstack/kilerstack-clients/go@latest
```

```go
import ks "github.com/kilerstack/kilerstack-clients/go"
```

## Create a client

```go
c, err := ks.NewClient("https://myproject.base.example.com", anonKey)
if err != nil {
    log.Fatal(err)
}
defer c.Close()
```

1. Use the project URL: `https://<host>/p/<ref>` (path mode) or `https://<ref>.<base-domain>` (host mode).
   See [Keys and URLs](/how-to/keys-and-urls).
2. Use the anon key in an app. Use the service_role key only on your server.
3. Call `Close` when you are done. It stops the refresh timer and the Realtime socket.

Every request carries `apikey: <key>` and `Authorization: Bearer <token>`. The token is the access token of the
signed-in user, or the key when nobody is signed in.

| Option | Effect |
|---|---|
| `WithHTTPClient(h)` | Your own `*http.Client`. The default has a 60 second timeout. |
| `WithHeader(k, v)` | Adds a header to every request. |
| `WithSchema(name)` | Default Postgres schema for Data API calls. |
| `WithSessionStorage(s)` | Where the session lives. The default is memory. |
| `WithAutoRefresh(false)` | Turns the automatic token refresh off. Use it in tests. |
| `WithRealtimeHeartbeat(d)` | Heartbeat interval. Default 25 seconds. |
| `WithRealtimeTimeout(d)` | How long `Subscribe` and acknowledged sends wait. Default 10 seconds. |
| `WithRealtimeReconnectBackoff(d...)` | Waits between reconnect tries. The last value repeats. |

## Errors

The server answers with an error body. The client turns it into a typed error:

```go
_, err := c.From("todos").Insert(row).Execute(ctx)
var apiErr *ks.APIError
if errors.As(err, &apiErr) {
    fmt.Println(apiErr.Status, apiErr.Code, apiErr.Message, apiErr.Details, apiErr.Hint)
}
```

| Field | Meaning |
|---|---|
| `Service` | `auth`, `rest`, `storage`, `functions` or `realtime`. |
| `Status` | HTTP status. |
| `Code` | PostgREST or SQLSTATE code (`23505`, `PGRST116`), or the Auth error code (`invalid_credentials`). |
| `Message`, `Details`, `Hint` | The text of the server. |

Edge Functions give a `*ks.FunctionsError` with `Status`, `Message`, `Body` and `Header`.
`ks.ErrNoSession` means the call needs a signed-in user. `ks.ErrTimeout` and `ks.ErrNotJoined` come from Realtime.

Error messages never contain keys or tokens. Network errors drop the query string of the URL.

## Auth

```go
res, err := c.Auth.SignUp(ctx, ks.SignUpParams{Email: "me@example.com", Password: "a long password", Data: map[string]any{"nick": "ann"}})
if res.Session == nil {
    // The project asks for e-mail confirmation: the user has no session yet.
}
res, err = c.Auth.SignInWithPassword(ctx, ks.Credentials{Email: "me@example.com", Password: "a long password"})
user, err := c.Auth.GetUser(ctx)
```

| Call | What it does |
|---|---|
| `SignUp`, `SignInWithPassword` | E-mail or phone with a password. |
| `SignInWithOTP`, `VerifyOTP` | Magic link or one-time code, then check the code or token hash. |
| `SignInWithIDToken` | ID token from a native Google or Apple SDK. |
| `SignInAnonymously` | Anonymous user (the project must allow it). |
| `OAuthURL`, `SessionFromURL` | Build the provider address, then read the tokens from the redirect URL. |
| `SignOut(ctx, scope)` | `ScopeGlobal`, `ScopeLocal` or `ScopeOthers`. |
| `GetSession`, `CurrentSession` | `GetSession` refreshes a token that is about to end. `CurrentSession` makes no request. |
| `GetUser`, `UpdateUser` | Read or change the signed-in user. |
| `ResetPasswordForEmail`, `Resend` | Recovery and confirmation mails. |
| `SetSession`, `RefreshSession` | Use tokens from elsewhere, or refresh now. |

### Auth events

```go
off := c.Auth.OnAuthStateChange(func(ev ks.AuthEvent, s *ks.Session) {
    fmt.Println(ev) // SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, USER_UPDATED, MFA_CHALLENGE_VERIFIED
})
defer off()
```

The function runs in the goroutine that caused the change. No lock is held, so it may call the client.

### Automatic refresh

1. A timer refreshes the token 60 seconds before it ends.
2. A call that finds a token with less than 10 seconds left refreshes first. Many calls at once cause one refresh.
3. If the server refuses the refresh token (a 4xx answer), the client signs the user out and sends `SIGNED_OUT`.
4. `WithAutoRefresh(false)` turns steps 1 to 3 off.

### Session storage

Implement `SessionStorage` to keep the session between runs:

```go
type SessionStorage interface {
    Get() (*ks.Session, error) // return nil, nil when there is none
    Set(*ks.Session) error
    Remove() error
}
```

`ks.NewMemoryStorage()` is the default. The client loads the stored session when it first needs it.

### Multi-factor authentication

```go
f, err := c.Auth.MFA.Enroll(ctx, ks.EnrollParams{FriendlyName: "phone"})
// Show f.TOTP.QRCode or f.TOTP.URI, then ask for the first code.
_, err = c.Auth.MFA.ChallengeAndVerify(ctx, f.ID, code)
level, err := c.Auth.MFA.GetAuthenticatorAssuranceLevel(ctx) // level.Current == "aal2"
```

`Challenge`, `Verify`, `Unenroll` and `ListFactors` are there too.

### Admin API

Use `c.Auth.Admin` with the service_role key, on your server only.

```go
yes := true
u, err := c.Auth.Admin.CreateUser(ctx, ks.AdminUserAttributes{Email: "a@b.c", Password: "pw", EmailConfirm: &yes})
list, err := c.Auth.Admin.ListUsers(ctx, 1, 50) // list.Total, list.NextPage
link, err := c.Auth.Admin.GenerateLink(ctx, ks.GenerateLinkParams{Type: "magiclink", Email: "a@b.c"})
err = c.Auth.Admin.DeleteUser(ctx, u.ID, false)
```

The admin calls always send the client key, not the session token.

## Data API

`From(table)` starts a query. Add filters and modifiers, then call `Execute` or `Scan`.

```go
var todos []Todo
res, err := c.From("todos").
    Select("id, title, owner(name)", ks.WithCount(ks.CountExact)).
    Eq("done", false).
    Gte("created_at", since).
    Order("id", ks.Desc()).
    Range(0, 19).
    Scan(ctx, &todos)
fmt.Println(*res.Count)
```

| Call | Notes |
|---|---|
| `Select(columns, opts...)` | `""` means `*`. Put embedded resources in the string. |
| `Insert(values, opts...)` | A struct, a map or a slice. Returns no rows unless you add `Returning`. |
| `Update(values)`, `Delete()` | Always add a filter. |
| `Upsert(values, ks.OnConflict("id"))` | `ks.IgnoreDuplicates()` skips conflicts. |
| `Returning(columns)` | Ask for the changed rows. `Select` after a write does the same. |
| `Single()`, `MaybeSingle()` | One row, or zero or one row. `Single` gives `PGRST116` for 0 or many rows. |
| `CSV()` | Read the text with `Result.String()`. |
| `ks.WithCount(mode)`, `ks.Head()` | Count rows. `Head` sends a `HEAD` request: only the count comes back. |

Filters: `Eq`, `Neq`, `Gt`, `Gte`, `Lt`, `Lte`, `Like`, `ILike`, `Is`, `In`, `Contains`, `ContainedBy`, `Overlaps`,
`TextSearch`, `Match`, `Not`, `Or`, `And`, the range filters `RangeGt`, `RangeGte`, `RangeLt`, `RangeLte`,
`RangeAdjacent`, and `Filter(col, op, val)` for any PostgREST operator. Modifiers: `Order`, `Limit`, `Range`.

```go
c.From("t").Select("*").In("id", []int{1, 2, 3}).Not("status", "eq", "done").Or("age.lt.18,age.gt.65")
c.From("t").Select("*").Contains("tags", []string{"go"}).TextSearch("body", "fat cat", ks.SearchWebsearch, "english")
```

### Functions in Postgres (RPC)

```go
var sum int
_, err := c.RPC("add_numbers", map[string]any{"a": 1, "b": 2}).Scan(ctx, &sum)
```

`ks.RPCGet()` calls with `GET` (for `STABLE` and `IMMUTABLE` functions). The result is a query, so filters work on set-returning functions.

### Another schema

```go
rows := c.Schema("private_data").From("secrets").Select("*")
```

The schema must be exposed in the project's Data API settings.

## Storage

```go
c.Storage.CreateBucket(ctx, "avatars", ks.BucketOptions{Public: true, FileSizeLimit: 5 << 20, AllowedMimeTypes: []string{"image/*"}})
files := c.Storage.From("avatars")
```

Bucket calls: `ListBuckets`, `GetBucket`, `CreateBucket`, `UpdateBucket`, `EmptyBucket`, `DeleteBucket`.

| File call | What it does |
|---|---|
| `Upload(ctx, path, reader, opts)` | New object. Fails if the path exists, unless `Upsert` is set. |
| `Update(ctx, path, reader, opts)` | Replace an object. |
| `Download(ctx, path, transform)`, `DownloadTo` | Bytes, or a stream into a writer. |
| `List(ctx, prefix, opts)` | `ListOptions{Limit, Offset, SortBy, Search}`. Folders have a nil `ID`. |
| `Remove`, `Move`, `Copy` | Delete, rename, copy. `Move` and `Copy` take an optional target bucket. |
| `Info`, `Exists` | Details of one object. |
| `PublicURL(path, opts)` | Address in a public bucket. Makes no request. |
| `CreateSignedURL`, `CreateSignedURLs` | Links that work without a key until they expire. |
| `CreateSignedUploadURL`, `UploadToSignedURL` | One-time upload without a key. |
| `UploadResumable` | Large files with the TUS protocol. |

### Image transforms

```go
t := &ks.Transform{Width: 200, Height: 200, Resize: "cover", Quality: 80}
bytes, err := files.Download(ctx, "me.png", t)
url := files.PublicURL("me.png", &ks.PublicURLOptions{Transform: t})
signed, err := files.CreateSignedURL(ctx, "me.png", time.Hour, &ks.SignedURLOptions{Transform: t})
```

See [Image transforms](/how-to/image-transforms) for the limits of the server.

### Resumable uploads

```go
f, _ := os.Open("movie.mp4")
st, _ := f.Stat()
err := files.UploadResumable(ctx, "movie.mp4", f, st.Size(), &ks.ResumableOptions{
    ContentType: "video/mp4",
    ChunkSize:   6 << 20,
    Progress:    func(sent, total int64) { fmt.Printf("%d/%d\n", sent, total) },
})
```

After a network error the client asks the server for the offset and goes on from there.
A 4xx answer (a wrong key, a file that is too large) stops the upload at once.
See [Resumable uploads](/how-to/resumable-uploads).

## Functions

```go
res, err := c.Functions.Invoke(ctx, "hello", &ks.InvokeOptions{Body: map[string]any{"name": "Ann"}})
var out struct{ Message string }
err = res.JSON(&out)
```

The body goes as follows: `[]byte` and `io.Reader` as they are, a `string` as `text/plain`, anything else as JSON.
Set `Method` for other verbs. A `Content-Type` in `Headers` wins.

## Realtime

Realtime uses one WebSocket for all channels. `Channel(name)` returns the existing channel when the name is known.
Add handlers, then call `Subscribe`.

```go
ch := c.Realtime.Channel("room-1", ks.WithBroadcastSelf(), ks.WithPresenceKey("ann")).
    OnStatus(func(s ks.SubscribeStatus, err error) { log.Println(s, err) }).
    OnBroadcast("cursor", func(m ks.BroadcastMessage) { var p Point; _ = m.Decode(&p) }).
    OnPresenceSync(func() { log.Println(ch.PresenceState()) }).
    OnPostgresChanges(ks.PostgresChangesFilter{Event: "INSERT", Table: "todos", Filter: "owner=eq.5"}, func(c ks.PostgresChange) {
        log.Println(c.New)
    })
if err := ch.Subscribe(ctx); err != nil {
    log.Fatal(err)
}
```

| Call | What it does |
|---|---|
| `Subscribe(ctx)` | Joins and waits. Returns nil at `SUBSCRIBED`. |
| `Send(ctx, event, payload)` | Broadcast to the others. With `WithBroadcastAck()` it waits for the server. |
| `Track(ctx, payload)`, `Untrack(ctx)` | Publish or remove your presence. |
| `PresenceState()` | Who is present: payloads per presence key. |
| `Unsubscribe(ctx)` | Leave the channel. |
| `RemoveChannel(ctx, ch)` | Leave and forget the channel. The socket closes with the last channel. |
| `SetAuth(token)` | Set the token yourself. The client does it when the user signs in, refreshes or signs out. |

- **Callbacks:** each channel runs its callbacks one after the other, off the socket goroutine. A slow callback
  does not stop heartbeats or sends. The order of events stays.
- **Reconnect:** after a lost connection the client dials again with the backoff and rejoins every channel.
  `OnStatus` shows `CHANNEL_ERROR`, then `SUBSCRIBED`. Events that happened while you were away are lost.
- **Heartbeat:** the client sends one every 25 seconds. If the last one got no answer, it drops the socket and reconnects.
- **Postgres changes:** add the handler before `Subscribe`. The table must be in the `supabase_realtime` publication.
  See [Realtime](/how-to/realtime). Use `NewRaw` and `OldRaw` to decode the row into your own struct.
- **Private channels:** `ks.Private()` makes the server check the policies on `realtime.messages`.

::: warning
If a row is deleted within a few milliseconds of its insert, the server drops the `INSERT` and `UPDATE` events.
It checks row level security against the live row. `supabase-js` shows the same. Wait for an event before the next write if you need them all.
:::

## Testing

```sh
cd go                            # in a clone of kilerstack-clients
go test -race ./...             # unit tests with fake HTTP and WebSocket servers; no Docker
scripts/integration.sh          # starts a real kilerstack, creates a project, runs the integration tests
```

`scripts/integration.sh` needs Docker, Go, curl and python3. It builds the server from the repository, starts an
instance on ports 57400-57599, seeds a schema and two Edge Functions, runs `go test -tags integration`, then removes
everything. Use `scripts/integration.sh up` to keep the server running while you develop, and `down` to stop it.

In your own tests, use `WithAutoRefresh(false)` and a fake server (`httptest.NewServer`) that answers like kilerstack.

## What is not there

| Missing | What to do |
|---|---|
| PKCE flow, SAML, WebAuthn | Use the implicit flow (`OAuthURL` and `SessionFromURL`) or the Auth HTTP API. |
| Realtime through a proxy | Not supported. The socket dials the host directly. |
| Binary broadcast frames | Not supported. Send JSON payloads. |
| Broadcast over HTTP when not subscribed | Subscribe first. `Send` returns `ErrNotJoined` otherwise. |
| Foreign-table `Limit` and `Range` | Use the PostgREST syntax inside the select string. |
| Storage S3 protocol | kilerstack has none. |
| Image format conversion | The server accepts only `format=origin`. |
