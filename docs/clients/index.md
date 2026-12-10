# Client libraries

kilerstack projects speak the Supabase protocol. The official Supabase client libraries work with them.
These clients are small libraries in the [kilerstack-clients](https://github.com/kilerstack/kilerstack-clients) repository. They need no Supabase code.

Each client covers the same parts: Auth, the Data API (PostgREST), Storage, Edge Functions and Realtime.
Each one has unit tests and tests against a real kilerstack server.

| Language | Page | Needs |
|---|---|---|
| TypeScript | [TypeScript client](/clients/typescript) | Node 20+ or a browser, no dependency |
| Python | [Python client](/clients/python) | Python 3.10+, `httpx`, `websockets` (sync and async) |
| Go | [Go client](/clients/go) | Go 1.22+, no dependency |
| Dart and Flutter | [Dart client](/clients/dart) | Dart 3.5+, `http`, `web_socket_channel` |
| Swift | [Swift client](/clients/swift) | Swift 5.9+, iOS 15+, macOS 12+, no dependency |
| Kotlin | [Kotlin client](/clients/kotlin) | JVM 17+, Android-ready |

None of the clients is published to a package registry yet. Each page shows how to install from the repository.
For the server side (projects, migrations, functions, backups) see the [MCP server](/how-to/mcp) and the [admin API](/how-to/admin-api).
