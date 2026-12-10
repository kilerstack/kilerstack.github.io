# Realtime

Send and receive live messages with `supabase-js`: broadcast, presence and database changes (`postgres_changes`).

## Before you start

- You need a running project and its URL and anon key. See [Keys and URLs](/how-to/keys-and-urls).
- Install the client: `npm install @supabase/supabase-js`.
- Check which Realtime runs on your server. The default is one shared Supabase Realtime container (`container`).
  `KILERSTACK_REALTIME=builtin` runs a Go server inside kilerstack instead. See [Switch components](/how-to/switch-components) and [Components and switches](/guide/components).
  The client code is the same in both modes.
- Realtime is on for every project. The WebSocket address is `<project url>/realtime/v1/websocket`. `supabase-js` builds it from the project URL.

```js
import { createClient } from '@supabase/supabase-js'

const supabase = createClient('https://<ref>.base.example.com', '<anon key>')
```

## Broadcast

Broadcast sends a message to every client on the same channel name.

```js
const room = supabase
  .channel('room-1', { config: { broadcast: { self: false, ack: true } } })
  .on('broadcast', { event: 'ping' }, (msg) => console.log(msg.payload))
  .subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      const ack = await room.send({ type: 'broadcast', event: 'ping', payload: { n: 1 } })
      console.log(ack) // 'ok'
    }
  })
```

- `self: true` sends the message back to the sender. The default is `false`.
- `ack: true` makes `send` wait for the server answer.
- A channel that is not subscribed sends over HTTP: `POST <project url>/realtime/v1/api/broadcast` with `{"messages":[{"topic":"room-1","event":"ping","payload":{}}]}` and the header `apikey`.

### Broadcast from the database

Call `realtime.send` in SQL:

```sql
select realtime.send('{"hello":"world"}'::jsonb, 'greeting', 'room-1', false);
```

The last argument is `private`. Its default is `true`. `realtime.broadcast_changes(...)` also exists.

- In `builtin` mode all projects can use this.
- In `container` mode only one project at a time can use it. The other projects log `replication_slot_in_use`. Client broadcast, presence and `postgres_changes` are not affected.

## Presence

Presence tells every client who is on a channel.

```js
const ch = supabase.channel('room-1', { config: { presence: { key: 'user-a' } } })
  .on('presence', { event: 'sync' }, () => console.log(ch.presenceState()))
  .on('presence', { event: 'join' }, (p) => console.log('join', p))
  .on('presence', { event: 'leave' }, (p) => console.log('leave', p))
  .subscribe(async (status) => {
    if (status === 'SUBSCRIBED') await ch.track({ online_at: new Date().toISOString() })
  })
```

Call `ch.untrack()` or `supabase.removeChannel(ch)` to leave.

## Database changes (postgres_changes)

### 1. Add the table to the publication

Realtime reads the publication `supabase_realtime`. A table that is not in it sends no events.

- **Panel, when you create a table:** tick **Enable Realtime** in **Table Editor > New table**.
- **Panel, for an existing table:** open **Database > Tables** and use the **Realtime** switch of the table.
- **Panel, publication view:** open **Database > Publications**, open `supabase_realtime`, and switch the table on.
- **SQL:**

  ```sql
  alter publication supabase_realtime add table public.messages;
  ```

You can also run it with [`db push`](/how-to/push-migrations) or [Run SQL](/how-to/run-sql).

### 2. Subscribe

```js
const channel = supabase
  .channel('messages-room-1')
  .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: 'room_id=eq.1' },
      (payload) => console.log(payload.new))
  .subscribe()
```

- `event` is `INSERT`, `UPDATE`, `DELETE` or `*`.
- Filters: `eq`, `neq`, `lt`, `lte`, `gt`, `gte`, `in`, `like`, `ilike`, `is`, `match`, `imatch`, `isdistinct`. A `not.` prefix negates one.
  Example: `filter: 'status=in.(open,pending)'`.
- RLS applies. A subscriber gets only the rows that its role may read. Sign the user in first, then pass the token to the socket:

  ```js
  const { data } = await supabase.auth.signInWithPassword({ email, password })
  await supabase.realtime.setAuth(data.session.access_token)
  ```

- `payload.old` holds only the primary key by default. Set `alter table public.messages replica identity full;` to get the whole old row.
- A row that the policy hides is not sent.

## Private channels and policies

A private channel checks policies on `realtime.messages` for broadcast and presence.

1. Write the policies. In the panel, open **Realtime > Policies** and press **Create policy**. Templates exist for broadcast receive and send, presence receive and send, and a channel named after the user. Or use SQL:

   ```sql
   create policy "users read priv rooms" on realtime.messages
     for select to authenticated
     using (realtime.topic() like 'priv-%' and extension in ('broadcast', 'presence'));

   create policy "users write priv rooms" on realtime.messages
     for insert to authenticated
     with check (realtime.topic() like 'priv-w%' and extension in ('broadcast', 'presence'));
   ```

2. Join as a private channel and send the user token:

   ```js
   await supabase.realtime.setAuth(session.access_token)
   const ch = supabase.channel('priv-room-1', { config: { private: true } }).subscribe()
   ```

To force this for the whole project, open **Realtime > Settings** and turn off **Allow public access to channels**. Every join must then be private.

## Realtime settings

1. Open **Realtime > Settings**.
2. Change the values and save.

| Setting | Panel label | Default | Range |
|---|---|---|---|
| `max_concurrent_users` | Max concurrent clients | 500 | 1 to 100000 |
| `max_events_per_second` | Max events per second | 500 | 1 to 100000 |
| `max_joins_per_second` | Max joins per second | 200 | 1 to 100000 |
| `max_channels_per_client` | Max channels per client | 100 | 1 to 10000 |
| `private_only` | Allow public access to channels (inverse) | `false` | `true` or `false` |
| `presence_enabled` | Enable presence | `false` | `true` or `false` |

`presence_enabled: true` switches presence on for every channel, whatever the client asks. An override stays after a restart.
With `container`, saving registers the project again, and that disconnects its open sockets once. Clients reconnect on their own.

API:

```sh
curl -s "$KILERSTACK_URL/api/admin/projects/<ref>/realtime/settings" -H "Authorization: Bearer $KILERSTACK_TOKEN"
curl -s -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/realtime/settings" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H 'content-type: application/json' \
  -d '{"max_concurrent_users":1000,"private_only":true}'
```

Send `null` for a key to remove its override.

## Test in the panel (Inspector)

1. Open **Realtime > Inspector**. The page connects from your browser to the project WebSocket.
2. Pick a role: `postgres` (service role key), `anon`, or `authenticated` (with **A random user** or a chosen user).
3. Type a **Channel**. Tick **Private channel** if the channel is private.
4. Choose what to **Listen to event types**: **Broadcast**, **Presence** or **Database changes**. For database changes enter the **Schema** and an optional **Table**.
5. To send, type the event name and the **Payload (JSON)** and press **Send broadcast**. Press **Clear messages** to empty the list.

The panel gets its keys from `POST /api/admin/projects/<ref>/realtime/token` with `{"role":"authenticated","user_id":"<uuid>"}`. For `authenticated` it returns the anon key and a one-hour user token.
If the Inspector says the Realtime service is not running, start the project first. **Realtime > Settings** shows the server state, memory, tenants and replication slots.

## Check it worked

1. Open the Inspector as `anon` and listen to **Database changes** on your table.
2. In the SQL Editor run `insert into public.messages(...) values (...)`. The event appears.
3. In a second tab, send a broadcast. The first tab receives it.
4. In your app, `subscribe()` calls back with `SUBSCRIBED`.
5. Open **Realtime > Settings** for the slot list. A project with a `postgres_changes` subscriber has one slot.

## If it fails

- **No `postgres_changes` event**: the table is not in `supabase_realtime`, or RLS hides the row from the subscriber. Check **Database > Publications**. Test as the same user.
- **Missing rows right after `SUBSCRIBED` on a cold project**: in `container` mode the first seconds can miss rows. Subscribe early, or retry the first read. The `builtin` server answers only after the subscription exists.
- **`MalformedJWT`, `JwtSignatureError`, `InvalidJWTToken: Token has expired ...`**: the token is wrong or old. Call `setAuth` with a fresh `access_token`.
- **`Unauthorized: You do not have permissions to read from this Channel topic`**: a private channel has no policy for this role. Add one in **Realtime > Policies**.
- **`PrivateOnly: This project only allows private channels`**: use `{ config: { private: true } }` or turn the setting off.
- **`MissingPartition` on the first private join of a new project** (`container` mode): `supabase-js` retries and the second join works.
- **`RealtimeDisabledForConfiguration`**: the binding is wrong (table not in the publication or bad column) and the client asked to wait. Fix the binding.
- **Too many connections or joins**: raise **Max concurrent clients** or **Max joins per second**. A load test with 1000 sockets needs more than the default 500.
- **Long polling does not work**: `/realtime/v1/longpoll` is not implemented in `builtin` mode. `supabase-js` uses WebSocket.
- **The Inspector says the service is not running**: start the project. See [Start, stop and delete a project](/how-to/start-stop-delete-project).
