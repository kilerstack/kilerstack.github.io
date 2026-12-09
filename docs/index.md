---
layout: home
title: kilerstack
titleTemplate: Self-hosted, Supabase-compatible backend for many projects

hero:
  name: kilerstack
  text: Your own backend for every app
  tagline: Run many Supabase-compatible projects on one small server. Keep your supabase-js code. Change only the URL.
  image:
    src: /logo.svg
    alt: kilerstack
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Why kilerstack
      link: /guide/introduction
    - theme: alt
      text: GitHub
      link: https://github.com/kilerstack/kilerstack

features:
  - icon: 🔌
    title: supabase-js compatible
    details: Auth, REST, Storage, Realtime and Edge Functions answer the way supabase-js expects. A real supabase-js test suite proves it.
  - icon: 🗂️
    title: Many projects, one server
    details: One Postgres cluster with a database per project, and auth and REST containers per project. A 4 GB server holds several apps.
  - icon: 🧩
    title: One Go binary
    details: Gateway, admin API, Storage, cron, backups and the web panel ship in a single binary. Docker runs the rest.
  - icon: 🖥️
    title: A panel you already know
    details: Table Editor, SQL Editor with Run as role, Auth, Storage, Functions, Logs and Advisors, in a familiar layout.
  - icon: 🚚
    title: Move from Supabase cloud
    details: Import schema, data and auth users from a cloud project. Reuse the JWT secret and existing sessions keep working.
  - icon: 🛟
    title: Backups built in
    details: Nightly pg_dump per project with retention, download and restore into a new project from the panel or the CLI.
---

<div style="max-width: 1152px; margin: 64px auto 0; padding: 0 24px">

## Your app does not change

```js
import { createClient } from '@supabase/supabase-js'

// before: https://abcd.supabase.co
const supabase = createClient('https://abcd.base.example.com', '<anon key>')

await supabase.auth.signInWithPassword({ email, password })
await supabase.from('notes').select('*')                 // PostgREST, row level security
await supabase.storage.from('avatars').upload(path, file)
supabase.channel('notes').on('postgres_changes', { event: '*', schema: 'public' }, onChange).subscribe()
await supabase.functions.invoke('hello')
```

## How it fits together

```text
 apps ──https──> Caddy (TLS) ──> kilerstack gateway ──┬─> GoTrue      (one per project)
                                 apikey, CORS,        ├─> PostgREST   (one per project)
                                 rate limits          ├─> Storage     (built in, Go)
                                                      ├─> Realtime    (shared, one tenant per project)
                                                      └─> Functions   (shared edge-runtime)
                                  Postgres 17: one database per project, cron and pg_net shims
```

## Who it is for

kilerstack is for people who run **their own** apps: indie developers, small studios, side projects that outgrew a free tier.
It is not a hosting platform for strangers: all projects on one server trust each other. Read
[Compatibility and limits](/guide/compatibility) before you move a production app.

Status: early, and running one production server. Expect rough edges, and please
[report them](https://github.com/kilerstack/kilerstack/issues).

</div>
