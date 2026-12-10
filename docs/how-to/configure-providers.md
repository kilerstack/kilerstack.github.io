# Configure sign-in providers

Turn on email, magic link, anonymous, OAuth or phone sign-in for one project.

## Before you start

- A running project. See [Create a project](/how-to/create-project).
- For OAuth: an account with the provider, and the right to add a redirect URL there.
- For phone: your own account with an SMS provider. kilerstack sends no SMS itself.
- Every save restarts the auth service of the project. Active sessions stay valid.

Find the callback URL of your project first. You register it at every OAuth provider.

```text
<project url>/auth/v1/callback
```

The panel shows it in each provider sheet. For the project URL, see [Keys and URLs](/how-to/keys-and-urls).

## Panel

Open **Authentication > Sign In / Providers**. The page has two parts: the **User signups** card and the provider list.

### User signups

| Switch | What it does | Default |
|---|---|---|
| Allow new users to sign up | Off blocks every new sign-up. Existing users still sign in. | on |
| Allow manual linking | A signed-in user can link another sign-in method. | off |
| Allow anonymous sign-ins | `signInAnonymously()` makes a user with no credentials. | off |
| Confirm email | A new user must confirm the address first. Needs SMTP. See [SMTP and emails](/how-to/smtp-and-emails). | off |

### Email and magic link

1. Select **Email** in the provider list.
2. Turn **Enable email provider** on or off.
3. Turn **Enable magic links and email OTP** on to allow `signInWithOtp({ email })`.
4. Set **Email OTP expiration** (60 to 86400 seconds, default 3600) and **Email OTP length** (6 to 10 digits).
5. Select **Save**.

The same sheet holds the password rules. See [Security settings](/how-to/security-settings).

### OAuth providers

The panel offers these providers:

Apple, Azure, Bitbucket, Discord, Facebook, Figma, GitHub, GitLab, Google, Kakao, KeyCloak, LinkedIn (OIDC), Notion, Slack (OIDC), Spotify, Twitch, Zoom.

1. Select the provider.
2. Copy the **Callback URL** and add it to the allowed redirect URLs in the provider console.
3. Paste the client ID and the secret from the provider console.
4. Turn **Enabled** on.
5. Select **Save**.

The secret is stored and never shown again. The sheet shows only **set** or **not set**.

| Provider | Client ID field | Secret field | Extra field |
|---|---|---|---|
| Apple | Client IDs | Secret key (for OAuth) | none |
| Azure | Application (client) ID | Secret value | Azure tenant URL |
| Bitbucket, Discord, Facebook, Figma, GitHub, LinkedIn (OIDC), Notion, Slack (OIDC), Spotify, Twitch, Zoom | Client ID | Client secret | none |
| GitLab | Application ID | Secret | Self-hosted GitLab URL (optional) |
| Google | Client IDs | Client secret (for OAuth) | **Skip nonce checks** |
| Kakao | REST API key | Client secret | none |
| KeyCloak | Client ID | Client secret | Realm URL (required) |

Notes for single providers:

- **Apple and Google:** enter several client IDs in one field, separated by commas. Put the web client first. Add the iOS bundle ID or the Android client ID after it.
- **Apple:** the OAuth secret key expires after 6 months. Generate a new one before then and paste it again.
- **Google on iOS:** turn **Skip nonce checks** on when the app uses `signInWithIdToken`. The Google iOS SDK cannot send a nonce.
- **Allow users without an email:** turn it on when the provider may return no address. The user row then has no email.

To remove a secret, turn the provider off first. Then clear the secret and save. The panel refuses to clear the secret of an enabled provider.

### Phone (SMS)

1. Select **Phone (SMS)** in the provider list.
2. Choose the **SMS provider**.
3. Enter the keys of that provider (table below).
4. Optional: change **SMS message** (use <span v-pre>`{{ .Code }}`</span> for the code), **SMS OTP expiration** (60 to 86400 seconds) and **SMS OTP length** (6 to 10 digits).
5. Turn **Enable phone sign-in** on and select **Save**.

| SMS provider | Fields |
|---|---|
| Twilio | Twilio account SID, Twilio auth token, Twilio message service SID |
| Twilio Verify | Twilio Verify account SID, Twilio Verify auth token, Twilio Verify service SID |
| MessageBird | MessageBird access key, MessageBird originator |
| Textlocal (community) | Textlocal API key, Textlocal sender |
| Vonage | Vonage API key, Vonage API secret, Vonage sender |

Tokens, keys and secrets are stored and never shown again. For your own SMS service, use the **Send SMS** hook under **Authentication > Auth Hooks** (beta).

## CLI

The CLI has no command for provider settings. Use the panel or the API.

## API

Provider settings are `GOTRUE_*` values of the `auth` scope. Create a token first. See [Admin tokens](/how-to/admin-tokens).

```sh
curl -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/env/auth" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H "Content-Type: application/json" \
  -d '{"set":{
    "GOTRUE_EXTERNAL_GITHUB_ENABLED":"true",
    "GOTRUE_EXTERNAL_GITHUB_CLIENT_ID":"<client id>",
    "GOTRUE_EXTERNAL_GITHUB_SECRET":"<client secret>",
    "GOTRUE_EXTERNAL_GITHUB_REDIRECT_URI":"<project url>/auth/v1/callback"
  }}'
```

The call answers `204` and restarts auth once. Use `"delete": ["KEY"]` to remove a key. An empty value in `set` is an error.
Key names follow the pattern `GOTRUE_EXTERNAL_<PROVIDER>_*`, for example `GOTRUE_EXTERNAL_GOOGLE_SKIP_NONCE_CHECK`.
Other keys: `GOTRUE_EXTERNAL_PHONE_ENABLED`, `GOTRUE_SMS_PROVIDER` (`twilio`, `twilio_verify`, `messagebird`, `textlocal`, `vonage`), `GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED`, `GOTRUE_DISABLE_SIGNUP`.

kilerstack owns some keys (database, JWT secret, API host, mail URL paths). A write to them fails with `... is managed by kilerstack`.

## Use it in your app

```js
// OAuth
await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: 'https://app.example.com/' } })

// Email magic link or OTP
await supabase.auth.signInWithOtp({ email: 'me@example.com' })

// Phone: send the code, then check it
await supabase.auth.signInWithOtp({ phone: '+15551234567' })
await supabase.auth.verifyOtp({ phone: '+15551234567', token: '123456', type: 'sms' })

// Anonymous
await supabase.auth.signInAnonymously()
```

The `redirectTo` URL must be in the allow list. See [Redirect URLs](/how-to/redirect-urls).

## Check it worked

1. Open the sheet again. The provider shows as enabled and the secret shows **set**.
2. Start the sign-in from your app. The provider page must open and send you back.
3. Without a browser, call `GET <project url>/auth/v1/settings` with the anon key as `apikey`. The answer lists the enabled providers.

```sh
curl "<project url>/auth/v1/settings" -H "apikey: <anon key>"
```

## If it fails

| Symptom | Cause and fix |
|---|---|
| `Enter the client id.` or `Enter the secret.` | A provider cannot be enabled without both. Fill both fields. |
| `Enter the realm url.` | KeyCloak needs the realm URL. |
| `Enter a full URL, such as https://example.com.` | An extra URL field needs `http://` or `https://`. |
| `Not saved: ...` | The new settings did not start. The old settings stay. Read **Logs > Auth**. |
| `Saved, but auth did not restart` | The values are stored, but the service failed. Read **Logs > Auth** and fix the value. |
| Provider says `redirect_uri_mismatch` | The callback URL at the provider differs from `<project url>/auth/v1/callback`. Copy it from the sheet. |
| After sign-in you land on the Site URL | Your `redirectTo` is not in the allow list. See [Redirect URLs](/how-to/redirect-urls). |
| Sign-up answers `signup_disabled` | **Allow new users to sign up** is off. |
| Phone code never arrives | The panel does not test your SMS account. Check keys, sender and balance at the SMS provider. |
