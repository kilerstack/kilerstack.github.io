# Python client

`kilerstack` for Python is a client for one project. It covers auth, REST, storage, Edge Functions and realtime.
It has a blocking client and an `asyncio` client. Both have the same names.

The Supabase clients also work with kilerstack. See [Connect client libraries](/how-to/connect-clients).

## Install

The package is not on PyPI yet. Install it from the Git repository:

```sh
pip install "git+https://github.com/kilerstack/kilerstack-clients@v0.1.0#subdirectory=python"
```

It needs Python 3.10 or newer. It has two dependencies:

| Package | Use |
|---|---|
| `httpx` | HTTP for every module. |
| `websockets` | The realtime socket. |

## Create a client

You need the project URL and a key. Find them in the panel under **Connect**, or run `kilerstack project keys <ref>`.
See [Keys and URLs](/how-to/keys-and-urls).

```python
from kilerstack import create_client

client = create_client("http://127.0.0.1:8000/p/<ref>", "<anon key>")
# ... use it
client.close()
```

The blocking client runs the async code on a background thread. `close()` stops the thread. You can also use `with`:

```python
with create_client(url, key) as client:
    print(client.from_("todos").select("*").execute().data)
```

For `asyncio` code, use `create_async_client`. Add `await` to every call that talks to the server:

```python
import asyncio
from kilerstack import create_async_client

async def main():
    async with create_async_client(url, key) as client:
        res = await client.from_("todos").select("*").execute()
        print(res.data)

asyncio.run(main())
```

### Options

```python
from kilerstack import ClientOptions, FileStorage

options = ClientOptions(
    schema="public",                        # default schema for from_() and rpc()
    headers={"x-app": "demo"},              # sent with every request
    timeout=30,                             # seconds, every HTTP request
    auto_refresh_token=True,                # refresh the session before it expires
    persist_session=True,                   # keep the session in `storage`
    storage=FileStorage("session.json"),    # default: memory
    raise_on_error=True,                    # REST: raise APIError (False: return it)
    realtime={"heartbeat_interval": 25},    # see "Realtime"
)
client = create_client(url, key, options)
```

Use the anon key in apps. Use the `service_role` key only on your servers. It bypasses row level security.

## Auth

```python
client.auth.sign_up(email="me@example.com", password="a-long-password", data={"nick": "me"})
client.auth.sign_in_with_password(email="me@example.com", password="a-long-password")
client.auth.sign_out()
```

Each sign-in returns `AuthResponse(user, session)`. The client keeps the session and sends its access token with
every request. It refreshes the token before it expires. Call `client.auth.get_session()` to read the session.

| Method | What it does |
|---|---|
| `sign_up(email=, password=, data=, redirect_to=)` | Creates a user. With e-mail confirmation on, `session` is `None`. Phone sign-up takes `phone=`. |
| `sign_in_with_password(email=, password=)` | Signs in. |
| `sign_in_with_otp(email=)` | Sends a magic link or a code. Finish with `verify_otp`. |
| `verify_otp(type=, email=, token=)` | Checks a code. Use `token_hash=` for a link. |
| `sign_in_with_id_token(provider=, token=)` | Signs in with an ID token from a native SDK. |
| `sign_in_with_oauth(provider=, redirect_to=)` | Returns the URL that starts an OAuth sign-in. It sends no request. |
| `get_session_from_url(url)` | Finishes an OAuth sign-in from the URL the server redirected to. |
| `sign_in_anonymously()` | Creates an anonymous user. The server must allow it. |
| `get_user()`, `update_user(...)` | Reads and changes the user. |
| `reset_password_for_email(email)` | Sends a recovery e-mail. |
| `refresh_session()`, `set_session(access, refresh)` | Manual control of the tokens. |
| `sign_out(scope="global")` | Ends the session. The local session is removed even if the server is down. |
| `on_auth_state_change(callback)` | Calls `callback(event, session)`. Events: `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`, `USER_UPDATED`. |

A callback can be a normal function or an `async def`. `on_auth_state_change` returns an object with `unsubscribe()`.

### OAuth

1. Add the redirect URL to the allow-list. See [Redirect URLs](/how-to/redirect-urls).
2. Open `client.auth.sign_in_with_oauth(provider="google", redirect_to="myapp://cb").url` in a browser.
3. Give the final URL to `client.auth.get_session_from_url(url)`.

The client uses the implicit flow. The tokens come back in the URL fragment. PKCE is not implemented.

### Session storage

The default storage is memory. Use `FileStorage(path)` for scripts. The file has mode `0600`.
For another place (a keyring, a database), write a class with `get_item`, `set_item` and `remove_item`.

```python
class KeyringStorage:
    def get_item(self, key): ...
    def set_item(self, key, value): ...
    def remove_item(self, key): ...
```

To turn the background refresh off, set `auto_refresh_token=False`. An expired token is still refreshed when you
read the session.

### Multi-factor authentication

```python
f = client.auth.mfa.enroll(friendly_name="phone")          # f["totp"]["qr_code"], f["totp"]["secret"]
client.auth.mfa.challenge_and_verify(factor_id=f["id"], code="123456")
client.auth.mfa.get_authenticator_assurance_level()        # {"current_level": "aal2", ...}
client.auth.mfa.unenroll(f["id"])
```

### Admin

These calls need the `service_role` key. Never run them on a user's device.

```python
admin = client.auth.admin
user = admin.create_user(email="a@example.com", password="pw", email_confirm=True).user
admin.list_users(page=1, per_page=50).users
admin.update_user_by_id(user.id, user_metadata={"plan": "pro"})
admin.generate_link(type="magiclink", email="a@example.com").action_link
admin.delete_user(user.id)
```

## REST

`client.from_("table")` starts a query. Call one verb, add filters, then call `execute()`.

```python
rows = client.from_("todos").select("id, title, owner(name)").eq("done", False).order("id", desc=True).limit(10).execute().data

client.from_("todos").insert({"title": "buy milk"}).execute()
client.from_("todos").insert([{"title": "a"}, {"title": "b"}], returning="minimal").execute()
client.from_("todos").update({"done": True}).eq("id", 1).execute()
client.from_("todos").upsert({"id": 1, "title": "x"}, on_conflict="id").execute()
client.from_("todos").delete().eq("id", 1).execute()
```

`insert`, `update`, `upsert` and `delete` return the changed rows. Pass `returning="minimal"` to skip them.

| Filter | Example |
|---|---|
| `eq`, `neq`, `gt`, `gte`, `lt`, `lte` | `.gte("age", 18)` |
| `like`, `ilike`, `is_`, `in_` | `.in_("id", [1, 2, 3])`, `.is_("note", None)` |
| `contains`, `contained_by`, `overlaps` | `.contains("tags", ["a"])` |
| `text_search` | `.text_search("body", "cat", config="english", type="websearch")` |
| `not_` | `.not_("status", "eq", "done")` |
| `or_`, `and_` | `.or_("age.lt.18,age.gt.65")` |
| `match`, `filter` | `.match({"a": 1, "b": 2})`, `.filter("c", "gte", 3)` |

Other modifiers:

- `order(column, desc=False, nulls_first=None)`, `limit(n)`, `range(start, end)`.
- `select(columns, count="exact" | "planned" | "estimated", head=False)`. The count is `result.count`.
- `single()` expects one row. `maybe_single()` allows zero rows (`data` is `None`).
- `csv()` returns text.
- Call a Postgres function with `client.rpc("name", {"arg": 1})`. Add `get=True` for a GET request.
- Use another schema with `client.schema("name").from_("table")`. The project must expose the schema (Settings > Data API).

### Errors

`execute()` raises `APIError`. It has the fields that PostgREST sends:

```python
from kilerstack import APIError

try:
    client.from_("todos").insert({"title": None}).execute()
except APIError as e:
    print(e.code, e.message, e.details, e.hint, e.status)     # 23502 ... 400
```

If you prefer a returned error, create the client with `ClientOptions(raise_on_error=False)`.
Then `execute()` returns `APIResponse(data, count, error)`.

## Storage

```python
from kilerstack import TransformOptions

client.storage.create_bucket("avatars", public=True, file_size_limit=5_000_000, allowed_mime_types=["image/png"])
files = client.storage.from_("avatars")

files.upload("me.png", open("me.png", "rb"), content_type="image/png", upsert=True)
data = files.download("me.png")
small = files.download("me.png", transform=TransformOptions(width=64, height=64, resize="fill"))
files.list("folder", limit=50, search="me")
files.move("me.png", "old/me.png")
files.copy("old/me.png", "copy.png")
files.remove(["copy.png"])
```

- **Public URL:** `files.get_public_url("me.png", transform=TransformOptions(width=100))`. It sends no request.
- **Signed URL:** `files.create_signed_url("me.png", 3600)`. It works without a key.
- **Signed upload:** `files.create_signed_upload_url("a.txt")` returns a `token`. Another client calls `files.upload_to_signed_url("a.txt", token, data)`.
- **Resumable upload:** `files.upload_resumable("big.bin", fileobj, chunk_size=6 * 1024 * 1024)` uses TUS. It returns the upload URL. Pass that URL as `upload_url=` to resume after a failure.
- **Buckets:** `list_buckets`, `get_bucket`, `update_bucket`, `empty_bucket`, `delete_bucket`. A bucket must be empty before you delete it.

Image transforms take `width`, `height`, `resize` (`cover`, `contain`, `fill`) and `quality` (20-100). See [Image transforms](/how-to/image-transforms).
Errors are `StorageError` with `status` and `code`.

## Functions

```python
res = client.functions.invoke("hello", body={"name": "world"})
print(res.data, res.status_code)
```

A `dict` or `list` body goes out as JSON. A `str` goes out as `text/plain`. `bytes` go out as `application/octet-stream`.
Set `Content-Type` in `headers=` to change this. The answer `data` is parsed JSON, text or bytes, by the response type.

| Error | When |
|---|---|
| `FunctionsHttpError` | The function answered with a status outside 200-299. It has `status` and `body`. |
| `FunctionsRelayError` | The function runtime failed (header `x-relay-error`). |
| `FunctionsFetchError` | The request got no answer: network, DNS or time-out. |

## Realtime

```python
channel = client.realtime.channel("room1", {"broadcast": {"self": True, "ack": True}})
channel.on_broadcast("ping", lambda msg: print(msg["payload"]))
channel.on_postgres_changes("*", lambda c: print(c["eventType"], c["new"], c["old"]), schema="public", table="todos")
channel.subscribe()                                   # async client: await channel.subscribe()
channel.send_broadcast("ping", {"hello": "world"})    # True or False with ack, else None
```

Add all listeners before `subscribe()`. It returns when the server accepts the join. It raises `RealtimeError`
when the server refuses or does not answer. Pass `subscribe(callback)` to get `SUBSCRIBED`, `TIMED_OUT`,
`CHANNEL_ERROR` and `CLOSED` later too, for example after a reconnect.

- **Broadcast:** `on_broadcast(event, callback)`. The callback gets `{"type", "event", "payload"}`. Use `"*"` for all events.
  `client.realtime.send_broadcast(topic, event, payload)` sends over HTTP without a channel.
- **Presence:** `on_presence("sync" | "join" | "leave", callback)`, `track(payload)`, `untrack()` and `presence_state()`.
  Each state has a `presence_ref`. Give your own key with `{"presence": {"key": "alice"}}`.
- **Postgres changes:** the callback gets `schema`, `table`, `commit_timestamp`, `eventType`, `new`, `old` and `errors`.
  Add the table to the `supabase_realtime` publication first. See [Realtime](/how-to/realtime).
- **Private channels:** `{"private": True}` checks the policies on `realtime.messages`.
- **Token:** the client sends the session token to the socket. It pushes a new token after each refresh and goes back to the key on sign-out.

The socket sends a heartbeat every 25 seconds. If the server does not answer, the client reconnects. It tries after 1, 2, 5 and
then every 10 seconds, and joins its channels again. It tracks your presence again too.
Settings: `ClientOptions(realtime={"heartbeat_interval": 25, "timeout": 10, "reconnect_delays": (1, 2, 5, 10), "auto_reconnect": True})`.

In a blocking client, callbacks run on the background thread. Keep them short. A blocking call inside a callback raises `RuntimeError`.

## Errors

All errors derive from `KilerstackError`.

| Class | Raised by |
|---|---|
| `AuthError` (`status`, `code`), `AuthSessionMissingError` | auth |
| `APIError` (`code`, `details`, `hint`, `status`) | REST |
| `StorageError` (`status`, `code`) | storage |
| `FunctionsHttpError`, `FunctionsRelayError`, `FunctionsFetchError` | functions |
| `RealtimeError` | realtime |
| `NetworkError` | any HTTP call that gets no answer |

Network error messages leave out the query string of the URL. Keys and tokens stay out of your logs.

## Test your code

Give the client your own `httpx.AsyncClient` with a mock transport:

```python
import httpx
from kilerstack import AsyncClient, ClientOptions

def handler(request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, json=[{"id": 1}])

http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
client = AsyncClient("https://x.example.com", "key", ClientOptions(http_client=http))
```

Run the tests of the library:

```sh
cd python                       # in a clone of kilerstack-clients
python -m venv .venv && .venv/bin/pip install -e ".[dev]"
.venv/bin/pytest tests/unit
KILERSTACK_TEST_ORIGIN=http://127.0.0.1:8000 KILERSTACK_TEST_ADMIN_PASSWORD=... .venv/bin/pytest tests/integration
```

The integration tests create a temporary project and delete it. The gateway allows 10 sign-up, recovery, OTP and resend requests a minute per IP,
so do not run the suite twice in a minute.

## Limits

What the client does not do yet:

- No PKCE flow and no browser handling for OAuth. You open the URL.
- Realtime uses the JSON protocol (`vsn=1.0.0`). It does not use the binary frames of `2.0.0`.
- `download()` reads the whole file into memory. There is no streaming and no progress callback.
- `upload_resumable` needs the data in memory or in a seekable file.
- No `explain()` on queries and no typed row models. Rows are `dict`.
- The ID-token and phone/SMS sign-in paths have unit tests only. The integration tests have no SMS provider and no SMTP server.
- `get_claims()` reads the token. It does not check the signature.
- Storage vector and analytics buckets do not exist in kilerstack.
