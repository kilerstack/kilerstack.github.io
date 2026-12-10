# Manage users

List, search, create, invite, ban, sign out and delete the users of a project. Make magic and recovery links.

## Before you start

- A running project. See [Create a project](/how-to/create-project).
- For the panel: the admin login.
- For the API: the `service_role` key of the project. See [Keys and URLs](/how-to/keys-and-urls).
- Invites and recovery mails need SMTP. See [SMTP and emails](/how-to/smtp-and-emails).

The `service_role` key bypasses all limits. Use it on a server only.

## Panel

Open **Authentication > Users**.

### Find a user

1. Choose the field: **Email address**, **User ID**, **Phone number** or **Unified search**.
2. Type the text. The search matches part of the value.
3. Sort by **Created at**, **Last sign in at**, **Email** or **User ID**. Select a column title to sort.

The list shows 50 users per page. The column menu turns columns on and off: UID, Display name, Email, Phone, Providers, Provider type, Created at, Last sign in at.
The panel remembers your column choice.

### Create a user

1. Select **Add user**, then **Create new user**.
2. Enter the email and a password of at least 6 characters.
3. Keep **Auto confirm user?** on to skip the confirmation mail.
4. Select **Create user**.

### Invite a user

1. Select **Add user**, then **Send invitation**.
2. Enter the email.

The user gets a mail with a link to accept the invite and choose a password. This needs the own SMTP of the project.

### Actions on one user

Select a user to open the user sheet. It shows identities, sessions and metadata. The actions:

| Action | What it does |
|---|---|
| Send password recovery | Mails a reset link. The link works once. Needs SMTP. The user needs an email address. |
| Sign out everywhere | Ends every open session. The user signs in again when the access token expires. |
| Ban user | Blocks sign-in and token refresh. Choose 24 hours, 7 days, 30 days or until you remove the ban. |
| Unban user | Lets the user sign in again. |
| Delete user | Removes the user and all sessions. Type the user email to confirm. You cannot undo it. |

A ban keeps the data of the user.

## CLI

The CLI has no user commands. Use the panel or the API.

## API

Use the GoTrue admin API of the project. Send the `service_role` key as `apikey` and as `Authorization`.

```sh
URL=<project url>
SERVICE=<service_role key>
H=(-H "apikey: $SERVICE" -H "Authorization: Bearer $SERVICE" -H "Content-Type: application/json")
```

Create a user (confirmed, with metadata):

```sh
curl -X POST "$URL/auth/v1/admin/users" "${H[@]}" \
  -d '{"email":"ada@example.com","password":"a-long-password","email_confirm":true,"user_metadata":{"name":"Ada"}}'
```

List users (paged), get one, update one, delete one:

```sh
curl "$URL/auth/v1/admin/users?page=1&per_page=50" "${H[@]}"
curl "$URL/auth/v1/admin/users/<user id>" "${H[@]}"
curl -X PUT "$URL/auth/v1/admin/users/<user id>" "${H[@]}" -d '{"password":"a-new-long-password"}'
curl -X DELETE "$URL/auth/v1/admin/users/<user id>" "${H[@]}"
```

`PUT` takes `email`, `phone`, `password`, `email_confirm`, `user_metadata`, `app_metadata` and `ban_duration`.

Ban and unban:

```sh
curl -X PUT "$URL/auth/v1/admin/users/<user id>" "${H[@]}" -d '{"ban_duration":"24h"}'
curl -X PUT "$URL/auth/v1/admin/users/<user id>" "${H[@]}" -d '{"ban_duration":"none"}'
```

The duration is `none` or whole hours, such as `24h`.

Make a link without sending a mail. The type is `magiclink`, `recovery`, `signup` or `invite`.

```sh
curl -X POST "$URL/auth/v1/admin/generate_link" "${H[@]}" -d '{"type":"magiclink","email":"ada@example.com"}'
```

The answer has `action_link`, `email_otp`, `hashed_token`, `verification_type` and `redirect_to`.
Give `hashed_token` to `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })` for a server-side login.

Send an invite mail:

```sh
curl -X POST "$URL/auth/v1/invite" "${H[@]}" -d '{"email":"grace@example.com"}'
```

With supabase-js, the same calls exist as `supabase.auth.admin.createUser`, `listUsers`, `getUserById`, `updateUserById`, `deleteUser`, `generateLink` and `inviteUserByEmail`.

### Panel admin API

The panel uses a second API, under `/api/admin/projects/<ref>/auth`. It takes an admin token. See [Admin tokens](/how-to/admin-tokens).

| Call | Use |
|---|---|
| `GET users?field=email&q=ada&sort=created_at&dir=desc&page=1` | Search and list. `field` is `email`, `id`, `phone` or `unified`. |
| `GET users/<id>` | One user with identities and sessions |
| `POST users` `{"email","password","auto_confirm"}` | Create a user |
| `POST invite` `{"email"}` | Invite |
| `POST users/<id>/ban` `{"duration":"24h"}` | Ban or unban (`none`) |
| `POST users/<id>/recover` | Send the reset mail |
| `POST users/<id>/signout` | End all sessions |
| `DELETE users/<id>` | Delete |
| `GET audit-logs?page=1` | Auth audit log |

## Check it worked

- Create: the user appears in the list. For a confirmed user, `signInWithPassword` works.
- Ban: `signInWithPassword` fails for the user. After `none` it works again.
- Delete: the user is gone from the list. A `signInWithPassword` call fails.

## If it fails

| Symptom | Cause and fix |
|---|---|
| `Enter a valid e-mail address.` | The address has no `@` or domain. |
| `Password needs at least 6 characters.` | Use a longer password. The project may need more. See [Security settings](/how-to/security-settings). |
| `SMTP is not configured` | Invite and recovery need the own SMTP of the project. See [SMTP and emails](/how-to/smtp-and-emails). |
| `This user has no e-mail address.` | The user signed up by phone. Recovery needs an email. |
| `duration must be "none" or hours such as "24h"` | Use whole hours. For 30 days send `720h`. |
| `A user with this email address has already been registered` | The email exists. Update the user instead. |
| `401` from `/auth/v1/admin/...` | The key is the anon key. Send the `service_role` key. |
| `429` on sign-in tests | A rate limit. See [Security settings](/how-to/security-settings). |
