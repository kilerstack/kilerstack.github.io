# SMTP and emails

Send auth emails (confirm, invite, magic link, reset) from your own domain, and change their text.

## Before you start

- A running project. See [Create a project](/how-to/create-project).
- The SMTP host, port, user, password and a sender address from your mail service.
- Port 465 uses TLS at once. Other ports use STARTTLS when the server offers it.

A new project has no SMTP. Then:

- Sign-up confirms the address at once (`GOTRUE_MAILER_AUTOCONFIRM=true`).
- `resetPasswordForEmail` answers `200` and sends nothing.
- **Invite** and **Send recovery** in the panel fail with `SMTP is not configured`.

Set SMTP before real users arrive.

## Two ways to get a mail server

| Way | Scope | Where you set it |
|---|---|---|
| Own SMTP of a project | One project | Panel: **Authentication > Emails > SMTP Settings**, or the API |
| Shared SMTP of the server | Every project with no SMTP of its own | Server environment: `KILERSTACK_SMTP_*` |

The own SMTP of a project always wins over the shared one.

## Panel: own SMTP

1. Open **Authentication > Emails** and select **SMTP Settings**.
2. Turn **Enable custom SMTP** on.
3. Enter **Sender email address**, **Sender name** (optional), **Host**, **Port number** (default 587), **Username** and **Password**.
4. Select **Save**. Auth restarts.
5. Enter an address in **To** and select **Send test email**.

Rules of the form:

- Host and sender email are required. The port must be 1 to 65535.
- A user needs a password. Leave the password empty to keep the stored one.
- Turn **Enable custom SMTP** off to delete all six settings.

The test runs from the kilerstack server, not from Docker. A host name that only Docker knows can fail the test and still work for auth.
The test mail connects with the saved settings and shows the answer of the server, for example `250 2.0.0 OK`.
When it fails, it names the step: `connect`, `starttls`, `auth`, `sender`, `recipient` or `data`.

On a production server the test refuses loopback and private addresses. Set `KILERSTACK_SMTP_ALLOW_PRIVATE=1` on the server to allow them.
A link-local, multicast or carrier-grade NAT address is always refused.

## Server: shared SMTP

Set these in the environment of the kilerstack service, then restart it.

| Variable | Meaning |
|---|---|
| `KILERSTACK_SMTP_HOST` | Mail server host. Required. |
| `KILERSTACK_SMTP_ADMIN_EMAIL` | Sender address. Required. |
| `KILERSTACK_SMTP_PORT` | Port. Default 587. |
| `KILERSTACK_SMTP_USER`, `KILERSTACK_SMTP_PASS` | Login. Optional. |
| `KILERSTACK_SMTP_SENDER_NAME` | Sender name. Optional. |

Without both required values the shared server is off. The panel then shows
"This project uses the shared mail server of this installation" on the **Emails** page.

Known gaps of the shared server (checked in the code):

- **Send test email** answers `SMTP is not configured`. The test reads the project settings only.
- **Invite** and **Send recovery** in the panel give the same error.
- The **Confirm email** switch refuses with `Set up SMTP first`.

To turn confirmation on with a shared server, use the API:

```sh
curl -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/env/auth" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H "Content-Type: application/json" \
  -d '{"set":{"GOTRUE_MAILER_AUTOCONFIRM":"false"}}'
```

Or create the project with `--confirm-email`. Mails from your app (`signUp`, `resetPasswordForEmail`, `signInWithOtp`) do use the shared server.

## Panel: confirm email

1. Open **Authentication > Sign In / Providers**.
2. In **User signups**, turn **Confirm email** on.
3. Select **Save**.

Do this after the test mail works. With the switch on, a new user gets no session until the link is used.

## Panel: templates

Open **Authentication > Emails**. Six templates exist.

| Template | Slug | Sent when |
|---|---|---|
| Confirm sign up | `confirm-sign-up` | A user signs up and confirmation is on |
| Invite user | `invite-user` | You invite a user |
| Magic link or OTP | `magic-link` | A user asks for a link or code |
| Change email address | `change-email` | A user changes the address |
| Reset password | `reset-password` | A user asks for a reset |
| Reauthentication | `reauthentication` | A sensitive change needs a code |

1. Select a template.
2. Change the **Subject heading** and the HTML body in **Source**. **Preview** shows sample data.
3. Select **Save**. Auth restarts.

Select **Reset template** to go back to the built-in text.

Variables (Go template syntax):

::: v-pre
| Variable | Value |
|---|---|
| `{{ .ConfirmationURL }}` | The link the user selects |
| `{{ .Token }}` | The one-time code (6 digits by default) |
| `{{ .TokenHash }}` | The hashed token, for your own link |
| `{{ .SiteURL }}` | The Site URL of the project |
| `{{ .Email }}` | The address of the user |
| `{{ .NewEmail }}` | The new address (**Change email address** only) |
| `{{ .Data }}` | The `user_metadata` of the user |
| `{{ .RedirectTo }}` | The `redirectTo` of the request |

To send a code instead of a link, put `{{ .Token }}` in the **Magic link or OTP** template.
:::

A template with a syntax error is refused.

The preview runs in a sandbox. It shows inline styles and remote images, and runs no script.

### Security notifications

The same page has a **Security notifications** card. It sends an email when a password, email address, phone number, sign-in method or MFA factor changes. All seven switches are off by default and need SMTP.

## API

```sh
# Own SMTP
curl -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/env/auth" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H "Content-Type: application/json" \
  -d '{"set":{
    "GOTRUE_SMTP_HOST":"smtp.example.com","GOTRUE_SMTP_PORT":"587",
    "GOTRUE_SMTP_USER":"apikey","GOTRUE_SMTP_PASS":"<password>",
    "GOTRUE_SMTP_ADMIN_EMAIL":"noreply@example.com","GOTRUE_SMTP_SENDER_NAME":"My App"}}'

# Test mail
curl -X POST "$KILERSTACK_URL/api/admin/projects/<ref>/auth/smtp/test" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H "Content-Type: application/json" \
  -d '{"to":"me@example.com"}'

# Templates: list, read, save, reset, preview
curl "$KILERSTACK_URL/api/admin/projects/<ref>/auth/templates" -H "Authorization: Bearer $KILERSTACK_TOKEN"
curl -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/auth/templates/magic-link" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H "Content-Type: application/json" \
  -d '{"subject":"Your code","body":"<p>Code: {{ .Token }}</p>"}'
curl -X DELETE "$KILERSTACK_URL/api/admin/projects/<ref>/auth/templates/magic-link" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

The test call always answers `200`. Read `ok`, `error`, `step` and `response` in the body.

## Check it worked

1. The test mail arrives. The panel shows the server answer and the time.
2. In your app, call `supabase.auth.resetPasswordForEmail('me@example.com')`. The mail arrives with a working link.
3. Send one real mail to a real address after each deploy. The mail links reach the project through the server address.

## If it fails

| Symptom | Cause and fix |
|---|---|
| `SMTP is not configured` | The project has no own SMTP. See the known gaps above. |
| Test step `connect`: `refusing to connect to a private network address` | Production server. Use a public host, or set `KILERSTACK_SMTP_ALLOW_PRIVATE=1`. |
| Test step `connect`: `the host name ... does not resolve` | Fix the host name. |
| Test step `auth`: `535 ... authentication failed` | Wrong user or password. Many services want an app password or an API key as password. |
| Test step `sender` | The sender address is empty or the server refuses it. Use an address of a verified domain. |
| `Set up SMTP first` on **Confirm email** | The switch needs the own SMTP of the project. Save SMTP first, or use the API call above. |
| `Saved, but auth did not restart` | Read **Logs > Auth** and fix the value. |
| Reset mail sent, link goes to the wrong page | Set the Site URL and the redirect list. See [Redirect URLs](/how-to/redirect-urls). |
| Mails stop after a few tries | A rate limit applies. See [Security settings](/how-to/security-settings). |
| SMTP is gone after a restore | SMTP settings are not part of a backup. Enter them again. |
