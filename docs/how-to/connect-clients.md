# Connect client libraries

Point supabase-js, Flutter, Swift, Kotlin, React Native or plain HTTP at a kilerstack project.

This page adds client examples. For the URL forms, services and sign-in providers, read [Connect your app](/guide/connect).

## Before you start

- The project URL and the anon key. See [Keys and URLs](/how-to/keys-and-urls).
- A running project. See [Create a project](/how-to/create-project).
- For a mobile redirect such as `myapp://callback`, add it to the redirect URLs first. See [Redirect URLs](/how-to/redirect-urls).

Every client needs only two values: the project URL and the anon key. The URL is the project root, with no `/rest/v1` or other suffix.

kilerstack tests `supabase-js`. The other clients on this page use the same URL and key, but kilerstack does not test them.

## Panel

Select **Connect** in the top bar. The sheet has three tabs:

- **Framework:** Next.js, Vite, Expo and Node.js. It shows install, `.env` and client code with your values filled in.
- **Direct:** the Postgres connection string. The database listens on `127.0.0.1` of the server only. Use an SSH tunnel for remote access.
- **cURL:** two test calls.

Select **Verify connection** to call REST and Auth with the anon key.

## supabase-js (web, Node)

```sh
npm install @supabase/supabase-js
```

```js
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  'https://<ref>.<base domain>',   // or http://<server>/p/<ref>
  '<anon key>'
)

const { data, error } = await supabase.from('todos').select('*')
```

On a server, use the service_role key from an environment variable. Never put it in browser code.

```js
const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})
```

## React Native (Expo)

```sh
npx expo install @supabase/supabase-js @react-native-async-storage/async-storage react-native-url-polyfill
```

```sh
# .env
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.<base domain>
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
```

```js
import 'react-native-url-polyfill/auto'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } }
)
```

This is the code that the panel's Connect sheet shows for Expo.

Use host mode in production. `supabase-js` builds the session storage key from the first label of the URL. A stable ref keeps users signed in across app versions.

## Flutter (Dart)

```sh
flutter pub add supabase_flutter
```

```dart
import 'package:supabase_flutter/supabase_flutter.dart';

await Supabase.initialize(
  url: 'https://<ref>.<base domain>',
  anonKey: '<anon key>',
);

final supabase = Supabase.instance.client;
final rows = await supabase.from('todos').select();
```

Not tested by kilerstack. For deep links, add your scheme to the redirect URLs.

## Swift

Add the package `https://github.com/supabase/supabase-swift` in Xcode.

```swift
import Supabase

let supabase = SupabaseClient(
  supabaseURL: URL(string: "https://<ref>.<base domain>")!,
  supabaseKey: "<anon key>"
)
```

Not tested by kilerstack.

## Kotlin

Add the `supabase-kt` modules you need (for example `postgrest-kt` and `auth-kt`) to Gradle.

```kotlin
val supabase = createSupabaseClient(
    supabaseUrl = "https://<ref>.<base domain>",
    supabaseKey = "<anon key>"
) {
    install(Postgrest)
    install(Auth)
}
```

Not tested by kilerstack. Check the client's own docs for the current module names.

## Plain HTTP

Send the key in the `apikey` header. Send the user's access token in `Authorization` for calls that act as a user.

```sh
URL=https://<ref>.<base domain>

# REST
curl "$URL/rest/v1/todos?select=*" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"

# Auth: sign up, then sign in
curl -X POST "$URL/auth/v1/signup" -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"a-long-password"}'
curl -X POST "$URL/auth/v1/token?grant_type=password" -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"a-long-password"}'

# Functions
curl -X POST "$URL/functions/v1/hello" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
```

The `apikey` can also go in the URL as `?apikey=...`. Prefer the header.

Services live under one URL: `/auth/v1`, `/rest/v1`, `/storage/v1`, `/realtime/v1`, `/functions/v1`.
The gateway sends `Access-Control-Allow-Origin: *` and answers CORS preflight requests without a key. Browser apps on any origin can call it.

## Check it worked

```sh
curl -s -o /dev/null -w '%{http_code}\n' "$URL/auth/v1/health" -H "apikey: $ANON_KEY"   # 200
curl -s -o /dev/null -w '%{http_code}\n' "$URL/rest/v1/" -H "apikey: $ANON_KEY"          # 200
```

## If it fails

| Answer | Cause and fix |
|---|---|
| `401 No API key found in request` | The client sends no `apikey`. Pass the anon key to the client. |
| `401 Invalid authentication credentials` | Wrong key, key of another project, or a rotated key. Copy the current key. |
| `404 Project not found` | Wrong ref in the URL. |
| `503 Project is not running` | Start the project. See [Start, stop and delete a project](/how-to/start-stop-delete-project). |
| Users sign out after an app update | The URL changed (path mode to host mode, or a new ref). Keep one URL. |
| A deep link opens the site URL instead of the app | Add the link to the redirect URLs. See [Redirect URLs](/how-to/redirect-urls). |
