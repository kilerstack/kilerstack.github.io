# Redirect URLs

Set the Site URL and the list of allowed redirect URLs, so mail links, OAuth and mobile deep links return to your app.

## Before you start

- A running project. See [Create a project](/how-to/create-project).
- Every `redirectTo` or `emailRedirectTo` that your app sends. Make a list of them.

Two settings decide where a user lands after a mail link or an OAuth sign-in:

| Setting | Env key | Meaning |
|---|---|---|
| Site URL | `GOTRUE_SITE_URL` | The default. Used when the app sends no `redirectTo`, or when it does not match the list. |
| Redirect URLs | `GOTRUE_URI_ALLOW_LIST` | Extra allowed addresses, separated by commas. |

A new project has the project URL as Site URL and an empty list.

## How a URL is checked

A `redirectTo` is allowed when one of these is true:

1. It has the same scheme, host and port as the Site URL. A loopback host (`localhost`, `127.0.0.1`) may use any port.
2. It matches one entry of the list.

A URL that matches nothing is **not rejected**. Auth silently uses the Site URL instead. This is the most common cause of "the link goes to the wrong page".

Matching rules for list entries:

- An entry is a pattern. `*` matches inside one part. `**` matches across `.` and `/`.
- `https://app.example.com/**` matches every page of that host.
- `https://app.example.com` matches that exact address only.
- `https://*.example.com/**` matches every subdomain.
- `myapp://**` matches every deep link of the scheme `myapp`.
- A `#fragment` is ignored in the check.
- An IP address host is refused, except loopback addresses. This holds even when the list contains it.
- A decimal IP address, such as `http://2130706433`, is always refused.

## Panel

Open **Authentication > URL Configuration**.

### Site URL

1. Enter a full URL, such as `https://app.example.com`.
2. Select **Save**. Auth restarts.

The Site URL must start with `http://` or `https://`. It cannot hold wildcards. An empty value is refused.

### Add a redirect URL

1. Select **Add URL** in **Redirect URLs**.
2. Enter the pattern in **URL**, such as `https://app.example.com/**` or `myapp://**`.
3. Select **Save URL**.

The pattern needs a scheme (`something://`), no spaces, and at most 500 characters. A duplicate is refused.

### Remove a redirect URL

Tick the URLs in the list and select **Remove selected**. When the list becomes empty, the setting is deleted.

## CLI

Set both at creation. A later change needs the panel or the API.

```sh
kilerstack project create myapp \
  --site-url https://app.example.com \
  --redirect-url 'myapp://**,https://app.example.com/**,http://localhost:3000/**'
```

`--redirect-url` takes a comma-separated list. Quote it, so the shell leaves `**` alone.

## API

```sh
curl -X PUT "$KILERSTACK_URL/api/admin/projects/<ref>/env/auth" \
  -H "Authorization: Bearer $KILERSTACK_TOKEN" -H "Content-Type: application/json" \
  -d '{"set":{
    "GOTRUE_SITE_URL":"https://app.example.com",
    "GOTRUE_URI_ALLOW_LIST":"myapp://**,https://app.example.com/**"}}'
```

`GOTRUE_URI_ALLOW_LIST` is one value. A write replaces the whole list. Read the old value first:

```sh
curl "$KILERSTACK_URL/api/admin/projects/<ref>/env/auth" -H "Authorization: Bearer $KILERSTACK_TOKEN"
```

## Use it in your app

```js
await supabase.auth.signUp({ email, password, options: { emailRedirectTo: 'https://app.example.com/welcome' } })
await supabase.auth.resetPasswordForEmail(email, { redirectTo: 'myapp://reset-password' })
await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: 'myapp://callback' } })
```

For a mobile app, register the scheme in the app (Expo: `scheme` in `app.json`). Then list the same scheme here.

## Check it worked

1. Request a reset mail with the `redirectTo` you added.
2. Open the link from the mail. The browser or app must open at your `redirectTo`, with tokens in the fragment.
3. Land on the Site URL instead? The URL is not on the list. Compare it with your entries, character by character.

## If it fails

| Symptom | Cause and fix |
|---|---|
| Link opens the Site URL | The `redirectTo` matches no entry. Add `scheme://**` or the exact page. |
| `myapp://callback` does not match `myapp://` | Add `myapp://**` or `myapp://callback`. An entry without `**` matches one address only. |
| `http://192.168.1.5:3000` never works | Auth refuses IP hosts except loopback. Use a host name, or `localhost`. |
| `https://app.example.com` does not match `https://app.example.com/welcome` | Write `https://app.example.com/**`. |
| Production redirects to `localhost` | The Site URL is still the dev value. Set the real one. |
| `Enter a URL with a scheme, such as https://app.example.com/** or myapp://callback.` | The pattern has no `://`. |
| `This URL is already in the list.` | Remove the old entry or skip it. |
| `Enter a full URL such as https://app.example.com.` | The Site URL needs `http://` or `https://`. |
| OAuth provider error `redirect_uri_mismatch` | This is the provider's list, not this one. Add `<project url>/auth/v1/callback` there. See [Configure providers](/how-to/configure-providers). |
