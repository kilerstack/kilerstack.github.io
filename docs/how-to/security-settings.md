# Security settings

Set rate limits, password rules, MFA, session lifetime, sign-up control and captcha for one project.

## Before you start

- A running project. See [Create a project](/how-to/create-project).
- Every save on these pages restarts the auth service of the project. A save takes a few seconds.
- The pages are under **Authentication** in the panel. Each card has its own **Save**.

## What stops an attack, in order

A sign-in request meets three layers. Each one is separate.

| Layer | Where | Counts by | Setting |
|---|---|---|---|
| 1. Gateway, per IP | kilerstack | IP address and project | Fixed in code |
| 2. Gateway, per account | kilerstack | Email address or phone number | Fixed in code |
| 3. Auth service | GoTrue | IP address, or user | **Authentication > Rate Limits** |

Layers 1 and 2 apply to callers with the **anon key** only. A `service_role` caller is a trusted server and is not limited.

## Gateway limits (fixed)

A fixed time window counts the requests. A client can burst up to twice the limit across the edge of a window.

Per IP address and project:

| Requests | Limit |
|---|---|
| `POST /auth/v1/token` (password and refresh grants) | 30 per minute |
| `POST /auth/v1/signup`, `recover`, `otp`, `magiclink`, `resend` | 10 per minute |
| `POST /auth/v1/verify` and MFA `challenge` and `verify` | 30 per minute |

Per account (the email or phone in the request body, case-insensitive, stored as a hash):

| Requests | Limit |
|---|---|
| Password sign-in (`/token?grant_type=password`) | 10 per 5 minutes |
| Code or link checks (`/verify`) | 10 per 10 minutes |
| Mails to one address (`recover`, `otp`, `magiclink`, `resend`) | 5 per 10 minutes |

The account limit stops one account under attack from many IP addresses. A 6-digit code has one million values, so 10 tries per 10 minutes make guessing impractical.
A request with no email or phone in the body (for example a refresh token) gets the IP limit only. `signup` is not in the account limit.

A blocked request gets:

```text
HTTP 429
Retry-After: <seconds>
{"code":429,"error_code":"over_request_rate_limit","msg":"Request rate limit reached"}
```

Behind a proxy such as Caddy, the gateway reads the last `X-Forwarded-For` entry. That is the address the proxy saw.
These limits have no setting. To change them, change `internal/gateway/ratelimit.go`.

## Auth service limits

Panel: **Authentication > Rate Limits**.

| Field | Meaning | Hint (default) |
|---|---|---|
| Rate limit for sending emails | Mails per hour from the project | 30 |
| Rate limit for sending SMS messages | SMS per hour | 30 |
| Rate limit for token refreshes | Per 5 minutes, per IP | 150 |
| Rate limit for token verifications | OTP and link checks per 5 minutes, per IP | 30 |
| Rate limit for anonymous users | Anonymous sign-ins per hour, per IP | 30 |
| Rate limit for OTP and magic-link requests | Per 5 minutes, per IP | 30 |
| Minimum interval per user | Seconds between mails to one user (custom SMTP) | 60 |

Each field accepts 1 to 100000 (the interval: 1 to 86400 seconds). An empty field uses the default. The panel shows the hourly value beside the 5-minute fields.

The card **IP address forwarding** has **Use the X-Forwarded-For header**. Keep it on. The gateway always sets the header. Without it every user would share the IP of the gateway.

## Password rules

Panel: **Authentication > Sign In / Providers > Email**.

| Field | Range | Default |
|---|---|---|
| Minimum password length | 6 to 128 | 6 |
| Password requirements | none, letters and digits, lower + upper + digits, lower + upper + digits + symbols | none |
| Prevent use of leaked passwords | on or off | off |
| Secure password change | Require a recent sign-in to change the password | off |
| Secure email change | Confirm a new address on both old and new | on |

**Prevent use of leaked passwords** asks the HaveIBeenPwned range API. The auth service needs internet access for it. The same switch is on **Attack Protection**.
Use 8 or more characters. Choose requirements that your users can accept.

## Sessions and tokens

Panel: **Authentication > Sessions**.

| Field | Meaning | Range |
|---|---|---|
| Enforce single session per user | A new sign-in ends the older session | on or off |
| Time-box user sessions | Force a new sign-in after N hours, whatever the activity. Empty or 0 means never | 0 to 8760 hours |
| Inactivity timeout | End a session with no refresh for N hours. Empty or 0 means never | 0 to 8760 hours |
| Access token expiry time | Life of the JWT. Short values mean more refresh calls | 300 to 604800 seconds (default 3600) |
| Detect and revoke potentially compromised refresh tokens | A refresh token used twice after the reuse interval ends the session | on (default) |
| Refresh token reuse interval | Seconds in which a used token still works (slow networks, parallel tabs) | 0 to 300 (default 10) |

A shorter access token limits the damage of a stolen token. It does not log out a banned user at once. For that, see [Manage users](/how-to/manage-users).
To change the JWT secret itself, see [Keys and URLs](/how-to/keys-and-urls).

## Sign-up control

Panel: **Authentication > Sign In / Providers > User signups**.

- **Allow new users to sign up** off: no new accounts. Sign-in of existing users and the admin API still work.
- **Allow anonymous sign-ins** on: `signInAnonymously()` makes users with no credentials. Lower **Rate limit for anonymous users** to limit abuse.
- **Confirm email** on: users must use the mail link first. See [SMTP and emails](/how-to/smtp-and-emails).

## Multi-factor authentication (TOTP)

Panel: **Authentication > Multi-Factor**.

| Field | Meaning |
|---|---|
| TOTP (app authenticator) | **Enabled** (default) allows enrollment and verification. **Disabled** blocks both. |
| Maximum number of per-user MFA factors | 1 to 100 (default 10) |

Users enroll with supabase-js:

```js
const { data } = await supabase.auth.mfa.enroll({ factorType: 'totp' })   // data.totp.qr_code, data.totp.secret
const { data: ch } = await supabase.auth.mfa.challenge({ factorId: data.id })
await supabase.auth.mfa.verify({ factorId: data.id, challengeId: ch.id, code: '123456' })
```

After `verify`, the session has the level `aal2`. The panel offers TOTP only.

kilerstack has no switch that forces MFA. Enforce it in the database with a row-level security policy on the data that needs it:

```sql
create policy "mfa only" on public.secrets
  as restrictive to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2');
```

This policy uses the standard `aal` claim of the GoTrue token. kilerstack tests enrollment, challenge and verify, but not this policy.
To warn users about factor changes, turn on the MFA notifications. See [SMTP and emails](/how-to/smtp-and-emails).

## Bot protection (captcha)

Panel: **Authentication > Attack Protection**.

1. Create a site at hCaptcha or Cloudflare Turnstile. Copy the secret key.
2. Choose the **Captcha provider**: **hCaptcha** or **Turnstile by Cloudflare**.
3. Paste the **Captcha secret**. It is stored and never shown again.
4. Turn **Enable captcha protection** on and select **Save**.

The panel refuses to turn captcha on without a secret.
Your client must then send the token with each sign-up, sign-in and reset:

```js
await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
```

## Audit log

Panel: **Authentication > Audit Logs**. Sign-ins, sign-ups and admin actions go to `auth.audit_log_entries`. Turn **Write audit logs to the database** off to save disk space.
Auth still writes them to its own log.

## API

All settings are `GOTRUE_*` values. Write them with one call. See [Configure providers](/how-to/configure-providers) for the call and its rules.

| Setting | Key |
|---|---|
| Access token expiry | `GOTRUE_JWT_EXP` (seconds) |
| Single session, time-box, inactivity | `GOTRUE_SESSIONS_SINGLE_PER_USER`, `GOTRUE_SESSIONS_TIMEBOX` (`24h`), `GOTRUE_SESSIONS_INACTIVITY_TIMEOUT` |
| Refresh token rotation, reuse interval | `GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED`, `GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL` |
| Password length, characters, leaked passwords | `GOTRUE_PASSWORD_MIN_LENGTH`, `GOTRUE_PASSWORD_REQUIRED_CHARACTERS`, `GOTRUE_PASSWORD_HIBP_ENABLED` |
| Sign-up off | `GOTRUE_DISABLE_SIGNUP=true` |
| MFA | `GOTRUE_MFA_TOTP_ENROLL_ENABLED`, `GOTRUE_MFA_TOTP_VERIFY_ENABLED`, `GOTRUE_MFA_MAX_ENROLLED_FACTORS` |
| Captcha | `GOTRUE_SECURITY_CAPTCHA_ENABLED`, `GOTRUE_SECURITY_CAPTCHA_PROVIDER` (`hcaptcha`, `turnstile`), `GOTRUE_SECURITY_CAPTCHA_SECRET` |
| Rate limits | `GOTRUE_RATE_LIMIT_EMAIL_SENT`, `_SMS_SENT`, `_TOKEN_REFRESH`, `_VERIFY`, `_ANONYMOUS_USERS`, `_OTP`, `GOTRUE_SMTP_MAX_FREQUENCY` (`60s`), `GOTRUE_RATE_LIMIT_HEADER` |

## Check it worked

- **Gateway limit:** send 11 wrong passwords for one email within 5 minutes. The 11th answer is `429` with a `Retry-After` header.
- **Password rule:** `signUp` with a short password answers `422` with `weak_password`.
- **Session:** after a time-box, `refreshSession()` fails and the user signs in again.
- **Captcha:** a sign-in without `captchaToken` is refused.

## If it fails

| Symptom | Cause and fix |
|---|---|
| Real users get `429` at an office or school | Many users share one IP. The per-IP limit counts them together. Spread the load, or ask for a higher limit in the code. |
| One user gets `429` on sign-in after typing wrong passwords | The account limit is 10 per 5 minutes. Wait for `Retry-After`. |
| `Use a whole number from 300 to 604800.` | The value is outside the range of the field. |
| `Enter the captcha secret before you turn captcha on.` | Paste the secret first. |
| `Choose one of the options.` | A select field got a value that is not in its list. Reload the page. |
| All users share one rate limit | **Use the X-Forwarded-For header** is off. Turn it on. |
| `Saved, but auth did not restart` | Read **Logs > Auth** and fix the value. |
