# Dart and Flutter client

The Dart client talks to one kilerstack project: Auth, the Data API, Storage, Edge Functions and Realtime.
It follows the shape of `supabase-js`. It is pure Dart. It works in Flutter (mobile, desktop, web), on the Dart VM and in server code.

The Supabase client libraries (`supabase_flutter`, `supabase`) also work with kilerstack. Use this client when you want a small library with no Supabase code in your app.

- Dart 3.5 or newer.
- Dependencies: `http` and `web_socket_channel`. The realtime socket must also work on the web.
- Source: [`dart/`](https://github.com/kilerstack/kilerstack-clients/tree/main/dart) in the kilerstack-clients repository.

## Install

There is no release on pub.dev yet. Use the repository:

```yaml
dependencies:
  kilerstack:
    git:
      url: https://github.com/kilerstack/kilerstack-clients
      path: dart
      ref: v0.1.0
```

## Create a client

```dart
import 'package:kilerstack/kilerstack.dart';

final client = KilerstackClient(
  'https://<ref>.base.example.com', // or http://<server>/p/<ref>
  '<anon key>',
);
```

The URL is the project root. Do not add `/rest/v1` or another suffix. Use the service_role key only on a server.

## Auth

```dart
await client.auth.signUp(email: 'me@example.com', password: 'a-long-password');
await client.auth.signInWithPassword(email: 'me@example.com', password: 'a-long-password');
await client.auth.signInWithOtp(email: 'me@example.com');                       // magic link or code
await client.auth.verifyOtp(email: 'me@example.com', token: '123456', type: OtpType.email);
final oauth = await client.auth.signInWithOAuth(OAuthProvider.google, redirectTo: 'myapp://callback');
// open oauth.url in a browser; when the app gets the callback URL:
await client.auth.getSessionFromUrl(callbackUri);

client.auth.currentUser;            // User?
client.auth.currentSession;         // Session?
client.auth.onAuthStateChange.listen((s) => print(s.event));
await client.auth.updateUser(data: {'nick': 'x'});
await client.auth.resetPasswordForEmail('me@example.com');
await client.auth.signOut();
```

The client refreshes the access token before it expires. Keep the session between app starts with a `SessionStorage`:

```dart
class PrefsStorage implements SessionStorage { /* read, write, delete with shared_preferences */ }

final client = KilerstackClient(url, anonKey, options: KilerstackOptions(sessionStorage: PrefsStorage()));
await client.initialize(); // loads the stored session
```

MFA (authenticator app) and the admin API (service_role key) are on `client.auth.mfa` and `client.auth.admin`.

## Database (REST)

```dart
final rows = await client.from('todos').select('id, title, owner:users(name)').eq('done', false).order('id').limit(20);
await client.from('todos').insert({'title': 'x'});
final created = await client.from('todos').insert({'title': 'y'}).select().single();
await client.from('todos').update({'done': true}).eq('id', 1);
await client.from('todos').upsert({'id': 1, 'title': 'z'}, onConflict: 'id');
await client.from('todos').delete().eq('id', 1);

final n = await client.rpc('add', params: {'a': 1, 'b': 2});
final r = await client.from('todos').select().count().response(); // r.count
```

Errors are `PostgrestException` (`message`, `code`, `details`, `hint`, `statusCode`).

## Storage

```dart
final files = client.storage.from('avatars');
await files.upload('me.png', bytes, const FileOptions(contentType: 'image/png', upsert: true));
final data = await files.download('me.png', transform: const TransformOptions(width: 100, height: 100, resize: ResizeMode.cover));
final url = files.getPublicUrl('me.png');                       // public bucket
final signed = await files.createSignedUrl('me.png', 3600);     // private bucket
await files.resumable('video.mp4', videoBytes, options: const FileOptions(contentType: 'video/mp4')).start();
```

## Edge Functions

```dart
final res = await client.functions.invoke('hello', body: {'name': 'Dart'});
print(res.data); // decoded JSON
```

A non-2xx answer throws `FunctionException`.

## Realtime

```dart
final channel = client.realtime
    .channel('room1')
    .onBroadcast(event: 'cursor', callback: (p) => print(p['payload']))
    .onPostgresChanges(event: PostgresChangeEvent.insert, table: 'todos', callback: (p) => print(p.newRecord))
    .onPresenceSync(() => print(channel.presenceState()));
await channel.subscribeAndWait();
await channel.sendBroadcastMessage(event: 'cursor', payload: {'x': 1, 'y': 2});
await channel.track({'status': 'online'});
```

The socket reconnects with a back-off and rejoins your channels. When the auth session changes, the client sends the
new token to the open channels.

## Test the client

```sh
dart test                  # unit tests, no server needed
tool/integration.sh        # tests against a real kilerstack server (see the script header)
```

## Not implemented

- PKCE, SSO, identity linking, `reauthenticate` and phone MFA.
- Binary realtime frames (protocol 2.0.0).
- Stored sessions by default. Plug a `SessionStorage` to keep the session.
- The `PASSWORD_RECOVERY` event. The client never emits it.

## Things to know

- Realtime starts the `postgres_changes` stream after a `system ok` message. Rows written before that message are missed. `subscribeAndWait` waits for it (10 seconds at most).
- A `DELETE` event carries only the primary key in the old record. A filter on another column hides `DELETE` events. Supabase behaves the same way.
- Anonymous sign-in is off by default (`anonymous_provider_disabled`).
- A public URL of a private bucket answers 404.
- Sign-up, recovery, OTP and resend are rate limited (10 per minute per IP). Run tests with users made through the admin API.
