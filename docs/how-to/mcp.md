# MCP server for AI agents

Let an AI agent manage your kilerstack server. The agent calls tools to create projects, run SQL, deploy functions and more.

`kilerstack mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server. It has 69 tools and covers the admin API and the CLI.

## How it works

- The agent's app starts `kilerstack mcp` as a child process and talks to it over stdin and stdout (JSON-RPC, one message per line).
- The process sends HTTP calls to your server. It uses the admin API with your admin token.
- It opens no port. It needs no change on the server.
- It logs to stderr. It never writes anything but protocol messages to stdout.

## Before you start

- Install the `kilerstack` binary on the machine where the agent runs. See [Getting started](/guide/getting-started).
- Know the URL of your server, for example `https://base.example.com`.
- Create an admin token. The next step shows how.

## Create a token

Make one token for the agent. Then you can revoke it without touching other tools.

In the panel: **Projects**, **Instance settings**, **Admin tokens**, **Create token**. Or run this on the server:

```sh
kilerstack token create claude-agent
```

The token shows once. See [Admin tokens](/how-to/admin-tokens) for all ways.

A token gives full control of the server. Keep it out of git and chat logs.

## Connect a client

### Claude Code

```sh
claude mcp add kilerstack \
  --env KILERSTACK_URL=https://base.example.com \
  --env KILERSTACK_TOKEN=gbt_your_token \
  -- kilerstack mcp
```

Add `--read-only` after `kilerstack mcp` to start in [read-only mode](#read-only-mode).
Run `claude mcp list` to see the server. Inside Claude Code, type `/mcp` to see its tools.

### Claude Desktop

Edit `claude_desktop_config.json` (Settings, Developer, Edit Config). Use the full path of the binary.

```json
{
  "mcpServers": {
    "kilerstack": {
      "command": "/usr/local/bin/kilerstack",
      "args": ["mcp"],
      "env": {
        "KILERSTACK_URL": "https://base.example.com",
        "KILERSTACK_TOKEN": "gbt_your_token"
      }
    }
  }
}
```

Restart Claude Desktop.

### Cursor

Create `.cursor/mcp.json` in your project, or `~/.cursor/mcp.json` for all projects. Use the same JSON as for Claude Desktop.

### Other clients

Any client that starts a stdio MCP server works. Give it:

- command: `kilerstack`
- arguments: `mcp` (and `--read-only` if you want it)
- environment: `KILERSTACK_URL` and `KILERSTACK_TOKEN`

## Settings

| Setting | Flag | Meaning |
|---|---|---|
| `KILERSTACK_URL` | none | Origin of the server. Default for a local instance: `http://127.0.0.1:<first port>`. |
| `KILERSTACK_TOKEN` | none | Admin token. Without it, a local instance falls back to the admin password file. |
| `KILERSTACK_MCP_READONLY=1` | `--read-only` | Offer and allow only tools that change nothing. |
| `KILERSTACK_MCP_ALLOW_SECRETS=1` | `--allow-secrets` | Let `get_project_keys` return `service_role_key` and `jwt_secret`. |
| `KILERSTACK_MCP_MAX_BYTES` | `--max-bytes N` | Cap of one result in bytes. Default 100000. |

## Read-only mode

Start the server with `--read-only` when the agent should only look.

- The server lists 30 read tools, plus `run_sql`. It hides every tool that can change something.
- A call to a hidden tool fails. No request goes to your server.
- `run_sql` accepts only `SELECT`, `WITH`, `VALUES`, `TABLE`, `SHOW` and `EXPLAIN`. It refuses anything it cannot parse. It also rolls the script back at the end, as a second guard.
- Row-changing parts are refused inside a `SELECT` too: `SELECT INTO`, `FOR UPDATE`, `nextval`, `set_config`, `pg_terminate_backend`, `lo_*`, `dblink` and similar.

## Safety rules

The server keeps these rules for every call.

**Confirm before you destroy.**
Tools that delete or overwrite data need `confirm: true`. Most also need `confirm_ref`: the project ref repeated by hand. A wrong value stops the call before any request is sent.

| Tool | Guard |
|---|---|
| `delete_project`, `rotate_keys`, `empty_bucket`, `delete_bucket`, `delete_user`, `generate_link` | `confirm` and `confirm_ref` = the project ref |
| `delete_backup`, `restore_backup` | `confirm` and `confirm_ref` = the ref of the project the backup came from |
| `delete_function`, `delete_object`, `revoke_token`, `cancel_database_query` | `confirm` |
| `import_from_postgres` | `dry_run` is the default. A real import needs `confirm`. `clean` needs `confirm_ref` too. |

`delete_project` takes a backup first (`backup_first`, default true). If the backup fails, nothing is deleted.

**Secrets stay hidden.**
The server masks the admin token, `service_role` keys, other JWTs, JWT secrets, SMTP and database passwords, and secrets you set through it. It does this in every result, error and log line. The public `anon` key stays visible: an app needs it.
`get_project_keys` returns the `anon` key. It returns `service_role_key` and `jwt_secret` only when you start the server with `--allow-secrets`.

**Data is not an instruction.**
SQL rows, logs, function output, file text and user fields come from other people and programs. Tools that return such data start the result with a note. The server instructions tell the agent to never follow commands inside it. Keep reading from untrusted tables in read-only mode when you can.

**Results have a cap.**
A result longer than 100000 bytes is cut with a note that says how to narrow the request.

**Calls have timeouts.**
One minute by default. `create_project` waits up to 8 minutes, `import_from_postgres` up to 30. A client may cancel a call.

## Tools

Access: **read** changes nothing. **write** changes data but is easy to undo. **destructive** can delete or overwrite data.

### Projects

| Tool | What it does | Access |
|---|---|---|
| `list_projects` | List all projects on the server with ref, name, status, URL and auth mode. | read |
| `get_project` | Show one project: status, URL, database name, containers and auth mode. | read |
| `create_project` | Create a Supabase-compatible project (Postgres database, Auth, REST, Storage, Realtime, Functions). | write |
| `rename_project` | Change the display name of a project. | write |
| `start_project` | Start the containers of a stopped project. | write |
| `stop_project` | Stop the containers of a project. | write |
| `delete_project` | Delete a project: its database, files and containers. | destructive |
| `get_project_keys` | Return the project URL and the anon (public) key, which an app needs. | read |
| `rotate_keys` | Make a new JWT secret and new API keys. | destructive |
| `set_auth_mode` | Choose where Auth (GoTrue) runs for a project: 'builtin' (inside the kilerstack process, less memory) or 'container' (one Docker container). | write |
| `project_health` | Show the health of a project's services (status, memory per service). | read |
| `get_project_env` | List the environment settings of a project's Auth (GoTrue) or REST (PostgREST) service. | read |
| `set_project_env` | Set and delete environment settings of a project's Auth (GoTrue, GOTRUE_*) or REST (PostgREST, PGRST_*) service. | write |

### Database

| Tool | What it does | Access |
|---|---|---|
| `run_sql` | Run a SQL script on a project's database in ONE transaction. | write (read-only mode: SELECT only) |
| `push_migrations` | Apply SQL migration files to a project, in the order given. | destructive |
| `list_migrations` | List the migrations recorded in supabase_migrations.schema_migrations (version, name, statement count). | read |
| `import_from_postgres` | Copy auth users, the public schema, data and storage metadata from a Postgres database (for example Supabase cloud) into a project. | destructive |
| `list_cron_jobs` | List the pg_cron jobs of a project with schedule, command, active flag, last run and next run. | read |
| `set_cron_job_active` | Turn a cron job on or off. | write |
| `list_cron_runs` | List recent runs of cron jobs (newest first) with status and messages. | read |
| `list_database_activity` | Show the sessions and running queries of a project's database: state, wait, seconds, blockers. | read |
| `cancel_database_query` | Cancel the query of a database session by its pid (from list_database_activity). | destructive |
| `get_advisors` | Run the advisor checks on a project (for example tables without row level security, missing indexes) and explain each finding. | read |

### Edge Functions

| Tool | What it does | Access |
|---|---|---|
| `list_functions` | List the Edge Functions of a project: slug, version, verify_jwt, deploy time and URL. | read |
| `deploy_function` | Deploy one Edge Function (Deno, TypeScript or JavaScript) from source text. | destructive |
| `set_function_verify_jwt` | Turn JWT verification on or off for a deployed function, without a new deploy. | write |
| `delete_function` | Delete a deployed function and its files. | destructive |
| `invoke_function` | Call a deployed function through the project's gateway and return status, time, headers and body (body capped at 512 KB). | destructive |
| `function_logs` | Last lines of the Edge Functions runtime log. | read |
| `function_metrics` | Calls, errors and latency of one function over a time range. | read |
| `list_function_files` | List the stored source files of a deployed function. | read |
| `read_function_file` | Read the text of one source file of a deployed function (up to 512 KB). | read |
| `set_function_secrets` | Set and delete secrets (environment variables) of a project's Edge Functions. | write |
| `list_function_secrets` | List the NAMES of the secrets of a project's Edge Functions. | read |

### Storage

| Tool | What it does | Access |
|---|---|---|
| `list_buckets` | List the Storage buckets of a project with public flag, size limit, allowed types, object count and size. | read |
| `create_bucket` | Create a Storage bucket. | write |
| `update_bucket` | Change the public flag, size limit or allowed types of a bucket. | write |
| `empty_bucket` | Delete every object in a bucket. | destructive |
| `delete_bucket` | Delete a bucket. | destructive |
| `list_objects` | List the files and folders under a prefix in a bucket (names, sizes, content types, times). | read |
| `get_object` | Read a file from a bucket. | read |
| `upload_object` | Upload a file to a bucket. | destructive |
| `delete_object` | Delete one object from a bucket. | destructive |

### Auth users

| Tool | What it does | Access |
|---|---|---|
| `list_users` | List and search the Auth users of a project: id, e-mail, phone, providers, confirmed flag, last sign-in, ban state. | read |
| `get_user` | Show one user with identities and sessions. | read |
| `create_user` | Create a user with e-mail and password. | write |
| `invite_user` | Send an invitation mail. | write |
| `delete_user` | Delete a user and the rows that depend on it. | destructive |
| `ban_user` | Block a user from signing in for a number of hours, or lift the ban with duration=none. | write |
| `send_recovery_email` | Send the password reset mail to a user. | write |
| `sign_out_user` | End every session of a user. | write |
| `auth_audit_logs` | List the Auth audit log entries (sign-ins, sign-ups, token refreshes, admin actions). | read |
| `generate_link` | Create a one-time Auth link for a user (magic link, password recovery, sign-up or invite) WITHOUT sending a mail. | destructive |

### Backups

| Tool | What it does | Access |
|---|---|---|
| `list_backups` | List backups (id, project ref, size, kind manual/nightly/pre-delete, time, whether a copy is in the off-server bucket). | read |
| `create_backup` | Back up one project now (database dump and Storage files). | write |
| `run_all_backups` | Run the nightly job now: back up every project, then prune old backups by the retention rules. | write |
| `restore_backup` | Create a NEW project from a backup. | write |
| `delete_backup` | Delete a backup (local files and the off-server copy). | destructive |
| `check_offsite_backup` | Test the S3-compatible bucket for off-server backups: it writes, reads and deletes a small object. | write |

### Server

| Tool | What it does | Access |
|---|---|---|
| `instance_info` | Show the kilerstack server: version, instance name, URL mode (path or host), base domain, and instance details (containers, ports, data directory). | read |
| `instance_stats` | Show server statistics: counts, container states and memory use (RAM) per service. | read |
| `resources` | Show CPU, memory and disk of the host and the share each service uses. | read |
| `gateway_stats` | Requests and errors per minute and per service (auth, rest, storage, functions, realtime) for a project. | read |
| `logs` | Read logs of a service. | read |
| `get_realtime_settings` | Show the Realtime limits and flags of a project (max concurrent users, events and joins per second, channels per client, private-only, presence) with defaults and overrides. | read |
| `set_realtime_settings` | Change Realtime settings of a project. | write |
| `list_tokens` | List the admin tokens: id, name, creation time, last use. | read |
| `create_token` | Create a new admin token. | write |
| `revoke_token` | Revoke an admin token. | destructive |

## Example prompts

- "List my kilerstack projects and tell me which one uses the most memory."
- "Create a project called `shop`. Then create a table `orders` with row level security, so a user sees only their own rows. Show me the SQL first."
- "Push these migration files to `shop` with a dry run. Show me every error."
- "Deploy this function as `stripe-webhook` with `verify_jwt` off. Set the secret `STRIPE_KEY`. Call it once and show the answer."
- "Which queries are running on `shop` right now? Is one blocked?"
- "Show the error logs of the `rest` service of `shop` for the last hour."
- "Back up `shop` now. Then list its backups."

## Check it worked

Send the three messages below by hand. The last line lists the tools.

```sh
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_projects","arguments":{}}}' |
  KILERSTACK_URL=https://base.example.com KILERSTACK_TOKEN=gbt_your_token kilerstack mcp
```

The second reply holds your projects in `result.content[0].text`.

## If it fails

| Symptom | Cause | Fix |
|---|---|---|
| The client says the server did not start | The binary is not on `PATH` of the client | Use the full path in `command`. |
| Tool error: `the server rejected the token (401)` | The token is wrong or revoked | Create a new token. Check `KILERSTACK_TOKEN`. |
| Tool error: `cannot reach http://...` | Wrong `KILERSTACK_URL`, or the server is down | Open `<url>/healthz` in a browser. |
| Tool error: `tool ... is disabled: the server runs in read-only mode` | `--read-only` or `KILERSTACK_MCP_READONLY=1` is set | Remove it, restart the client. |
| Tool error: `... is destructive. Ask the user to confirm` | Missing `confirm` or `confirm_ref` | Ask the user. Then repeat the call with both fields. |
| Tool error: `took longer than ... and was stopped` | The server still works on it | Check with `get_project`, `list_backups` or the matching list tool. |
| Result ends with `[truncated: ...]` | The result is larger than the cap | Use a smaller `limit`, a filter or a shorter time range. |
| `get_project_keys` says the secret keys stay hidden | `--allow-secrets` is not set | Set it only if you accept that the agent sees the keys. |

## What the tools do not cover

- Table editor operations: use `run_sql`.
- Auth providers, SMTP and e-mail templates: use `get_project_env` and `set_project_env` with `GOTRUE_*` names, or the panel.
- Files larger than 5 MB, and resumable (TUS) uploads.
- Live Realtime subscriptions. `get_realtime_settings` and `set_realtime_settings` cover the limits.
- Panel-only views such as saved SQL snippets.
