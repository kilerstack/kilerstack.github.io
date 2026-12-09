# Getting started

This runs kilerstack on your laptop. For a server, read [Deploy to a server](./deploy) after this page.

## Requirements

- Docker (Docker Desktop on macOS works)
- Go, the version in `go.mod`
- About 2 GB of free RAM

kilerstack has no release binaries yet. You build it from source.

## 1. Build and start

```sh
git clone https://github.com/kilerstack/kilerstack && cd kilerstack
go build -o bin/kilerstack ./cmd/kilerstack

export KILERSTACK_INSTANCE=dev KILERSTACK_PORT_RANGE=8000-8999
./bin/kilerstack serve
```

The first start pulls the images and creates the Postgres cluster. It takes a few minutes.
Then the panel and the gateway listen on `http://127.0.0.1:8000`.

The admin password is generated on the first start and stored in `data/dev/.admin_password`.
Set `KILERSTACK_ADMIN_PASSWORD` before the first start to choose your own.

## 2. Create a project

In the panel: **New project**. Or with the CLI, in a second terminal:

```sh
export KILERSTACK_INSTANCE=dev KILERSTACK_PORT_RANGE=8000-8999
./bin/kilerstack project create myapp
./bin/kilerstack project keys <ref>     # URL, anon key, service_role key
```

A project takes about 30 seconds to create.

## 3. Use it from your app

```js
import { createClient } from '@supabase/supabase-js'

const supabase = createClient('http://127.0.0.1:8000/p/<ref>', '<anon key>')
const { data, error } = await supabase.auth.signUp({ email: 'me@example.com', password: 'a-long-password' })
```

## 4. Add a schema

Write SQL in the panel's SQL Editor, or push your migration files:

```sh
./bin/kilerstack token create cli            # prints an admin token
export KILERSTACK_URL=http://127.0.0.1:8000 KILERSTACK_TOKEN=<token>
./bin/kilerstack db push <ref> ./supabase/migrations
./bin/kilerstack functions deploy <ref> ./supabase/functions
```

## Things to know early

- **Email:** a new project has no SMTP. Sign-up confirms addresses at once, and password reset mails are not sent.
  Set SMTP in the panel (Auth > SMTP) before real users arrive.
- **Mobile deep links:** a redirect such as `myapp://callback` works only after you add it to the redirect URLs
  (Auth > URL Configuration, or `--redirect-url` on `project create`).
- **Stop and clean up:** stop `serve` with Ctrl-C. Project containers keep running. Remove everything of one instance with
  `scripts/instance-clean.sh dev`.

Next: [Connect your app](./connect).
