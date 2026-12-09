# Introduction

kilerstack is a backend you run yourself. It speaks the same HTTP API as Supabase, so an app built with
`supabase-js` works against it after you change the project URL. One kilerstack server holds many projects.

*kiler* (say KEE-ler) is Turkish for "pantry": the shelf where you keep what your apps need.

## Why it exists

The official Supabase self-hosting setup runs one project per stack of about a dozen containers. That is fine for one app.
It gets heavy when you have five small apps, each with its own users and data.

kilerstack shares what can be shared and keeps apart what must stay apart:

| Shared by all projects | Separate per project |
|---|---|
| One Postgres 17 cluster | A database (`p_<ref>`) cloned from a template |
| One Realtime container (multi-tenant) | A GoTrue (auth) container |
| One edge-runtime for Edge Functions | A PostgREST container |
| The gateway, Storage, cron and the panel (one Go binary) | JWT secret, API keys, settings, backups |

An idle server with Postgres, Realtime and the panel uses about 1.3 GB of RAM. Each project adds two small containers.

## What you get

- **Auth:** GoTrue. Email and password, magic links, OTP, Google, Apple and GitHub sign-in, MFA, SMTP per project.
- **Database API:** PostgREST with row level security, like Supabase.
- **Storage:** a Go implementation of the Supabase Storage API with RLS on `storage.objects`, signed URLs and public buckets.
- **Realtime:** `postgres_changes`, broadcast and presence through the official Realtime server.
- **Edge Functions:** Deno functions on the official edge-runtime, with secrets and `verify_jwt`.
- **Cron and pg_net:** `cron.schedule` and `net.http_post` work, run by kilerstack.
- **Web panel:** Table Editor, SQL Editor, Auth, Storage, Functions, Database, Advisors and Logs.
- **CLI and admin API:** create projects, `db push` migrations, import from Supabase cloud, backups.

## What it is not

- **Not a multi-tenant host for strangers.** All projects share Postgres roles, and Edge Functions get a powerful
  database URL. Run projects you trust on one server.
- **Not feature-complete.** Image transforms, resumable uploads, the S3 protocol, branching, analytics and AI features are missing.
  See [Compatibility and limits](./compatibility).
- **Not affiliated with Supabase.** kilerstack uses the open source Supabase components (GoTrue, Realtime, edge-runtime,
  the Postgres image) and PostgREST, unchanged, as Docker images.

Next: [Getting started](./getting-started).
