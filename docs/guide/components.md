# Components and switches

kilerstack runs best-of-breed open source parts and replaces some of them with its own code. Each replacement is
**off by default** and chosen by one setting, so you can move one piece at a time and move back.

| Part | Default | Own implementation | Setting |
|---|---|---|---|
| Postgres 17 | `ghcr.io/supabase/postgres` | `ghcr.io/kilerstack/postgres`, built on the official Postgres image | `KILERSTACK_POSTGRES_IMAGE` (new instances only) |
| REST | PostgREST container per project | none (PostgREST stays) | |
| Auth | GoTrue container per project | GoTrue fork inside the kilerstack process | `KILERSTACK_AUTH=builtin`, or per project |
| Realtime | one Supabase Realtime container | Go server | `KILERSTACK_REALTIME=builtin` |
| Edge Functions | one edge-runtime container | Go supervisor and Deno, one process per function | `KILERSTACK_FUNCTIONS=builtin` |

## What changes when you switch

| | Default | Builtin |
|---|---|---|
| Auth, memory per project | about 11 MiB container | about 3 MB inside the server |
| Realtime, idle | about 190 MiB container | about 36 MiB inside the server, row events in about 20 ms |
| Functions, image and idle memory | 685 MB, 19 MiB | 211 MB, 2 MiB |
| Postgres image, size and idle memory | 1.19 GB, 119 MiB | 793 MB, 85 MiB |

The numbers come from a Mac with one project. They show the order of magnitude, not a guarantee.

## Trade-offs

- **Auth** shares the server process: a fault in auth code can affect every project, while a container fails alone.
  The auth code can also reach the server's local network. Do not allow tenants to set hook URLs.
- **Functions** isolate with processes and Deno permissions, not with V8 isolates. Many warm functions use a bit more
  memory than isolates. `Supabase.ai` is not available.
- **Realtime** supports `postgres_changes`, broadcast (client and from the database), presence and private channels.
  The long-poll transport is not implemented, because `realtime-js` uses WebSocket only.
- **Postgres image** has no `supautils`, so the `postgres` role cannot create extensions such as PostGIS on its own.
  `db push` and the SQL editor retry as the admin role. Changing the image of an existing cluster is not supported.

## Moving a running project

- **Auth** per project: `kilerstack project auth-mode <ref> builtin|container`. Users, sessions and refresh tokens stay,
  because both modes use the same tables. A token issued before the switch keeps working after it.
- **Realtime** and **Functions** are server-wide: set the variable and restart kilerstack. Remove the variable to go back.
- **Postgres image**: restore a backup into a new instance.

See [Compatibility and limits](./compatibility) for the feature matrix.
