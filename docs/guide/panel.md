# Web panel

The panel ships inside the kilerstack binary. It is server-rendered HTML with htmx: no Node build, no CDN.
Its layout follows the dashboard many developers already know: a top bar with the project switcher and **Connect**,
an icon rail for the modules, a sidebar for the module's pages, and side sheets for editing.

## Modules

| Module | What you can do |
|---|---|
| Home | Project status, URL, keys, last backup, requests and errors per service |
| Table Editor | Browse, filter, sort and edit rows; create tables with a live SQL preview; definitions; CSV, JSON and SQL export |
| SQL Editor | Tabs, saved queries, history, row limit, **Run as** `postgres`, `service_role`, `authenticated` (as a chosen user) or `anon` |
| Database | Tables, functions, triggers, indexes, roles, extensions, publications, cron jobs, backups, migrations |
| Authentication | Users, providers, SMTP and test mail, URL configuration, sessions, rate limits, MFA, email templates, policies |
| Storage | Buckets, files, settings, policies |
| Edge Functions | Functions, `verify_jwt`, a test panel, secrets (paste a `.env`), logs |
| Realtime | Settings and policies |
| Advisors | Security and performance checks with an explanation for each finding |
| Logs | Per service, with time range and filters; secrets are masked |
| Settings | General, API keys, Data API, instance settings |

## Keyboard

- `Ctrl K` (`Cmd K` on a Mac) opens the command menu: jump to a project, a table or a page.
- `?` lists every shortcut. `G` and then a letter jumps to a module.

## Security

The panel has one admin account. Login locks for 15 minutes after 5 failed attempts. Every form checks a CSRF token,
and secrets (SMTP passwords, provider secrets, function secrets) are never sent back to the browser.
If the panel is on the internet, put it behind HTTPS (see [Deploy](./deploy)).
