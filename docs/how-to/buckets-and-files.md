# Buckets and files

Create buckets, upload and download files, share them with public or signed URLs, and control access with policies.

## Before you start

- A running project. See [Create a project](/how-to/create-project).
- The URL and keys of the project. See [Keys and URLs](/how-to/keys-and-urls).
- Storage is served at `<project url>/storage/v1`. Files live on the disk of the server, not in a bucket service.
- The S3 protocol is not available. Calls to `/storage/v1/s3/*` answer `501`.

How access works:

| Caller | Key | Can do |
|---|---|---|
| Browser or app, not signed in | anon key | Only what a policy allows for the role `anon` |
| Signed-in user | anon key + user token | Only what a policy allows for `authenticated` |
| Your server | `service_role` key | Everything. It skips policies. |

Row-level security policies on `storage.objects` and `storage.buckets` decide. A new project has no policy, so apps cannot read or write private files until you add one.

Limits:

- The global file size limit is 50 MB. A bucket may set a lower limit, not a higher one.
- A bucket id has 1 to 100 characters from `A-Z a-z 0-9 _ space . -`. It cannot start with `.` or `-`.
- An object name has 1 to 1024 bytes. It cannot hold an empty, `.` or `..` segment.

## Panel

### Create a bucket

1. Open **Storage** and select **New bucket**.
2. Enter the **Bucket name**. You cannot change it later.
3. Turn **Public bucket** on to let anyone read files without authorization.
4. Optional: turn **Restrict file size** on and set the limit in KB, MB or GB.
5. Optional: turn **Restrict MIME types** on and enter a comma-separated list, such as `image/png, image/*`.
6. Select **Create**.

A bucket limit above the global limit is refused. A rejected upload leaves no file behind.
To change a bucket later, open it and select **Edit bucket**. The name stays fixed.

### Work with files

Open a bucket, then:

- **Upload files** or drop files on the page.
- **Create folder**. A folder is a path prefix. It exists after the first upload.
- Open a file to **Download**, **Copy URL** (public bucket), **Get signed URL** (private bucket), **Rename or move** or **Delete**.
- **Rename or move** works across buckets. A folder moves with up to 5000 objects.

A signed URL lasts 1 hour, 1 day, 7 days, 30 days or 1 year. Anyone with the URL can download the file until it expires.

### Empty or delete a bucket

1. Open the bucket and select **Empty bucket** or **Delete bucket**.
2. Type the bucket name to confirm.

Emptying removes all files and keeps the bucket. Deleting removes both. You cannot undo either. The API refuses to delete a bucket that still has files.

### Global size limit

Open **Storage > Settings**. Set the **Global file size limit** (KB, MB or GB, up to 5 GB). It applies at once to every project of the server. Stored files stay.

The environment variable `KILERSTACK_STORAGE_FILE_SIZE_LIMIT` sets the start value (for example `100MB`). A value saved in the panel wins.

### Policies

1. Open **Storage > Policies**. Each bucket has a card.
2. Select **New policy** on the card.
3. Select a template with **Use this template**, or write your own: name, command, roles, `USING` and `WITH CHECK`.
4. Check the SQL and select **Create policy**.

Templates:

| Template | Command | For |
|---|---|---|
| Public read | SELECT | `public`: anyone lists and downloads |
| Signed-in users can read | SELECT | `authenticated` |
| Signed-in users can upload | INSERT | `authenticated` |
| Owner only | ALL | A user reaches only own files (`owner_id`) |
| Own folder only | ALL | A user reaches only the folder named like the user id |
| Public read of JPG images | SELECT | `public`, extension `jpg` |

A policy expression cannot hold `;` or comments. To drop a policy, use **Drop policy**.

The same policy as SQL (the "own folder" case):

```sql
create policy "own folder" on storage.objects for all to authenticated
  using (bucket_id = 'docs' and (storage.foldername(name))[1] = (select auth.uid()::text))
  with check (bucket_id = 'docs' and (storage.foldername(name))[1] = (select auth.uid()::text));
```

To allow users to create buckets, add a policy on `storage.buckets` (for `INSERT` and `SELECT`). Run SQL in the panel or with [Run SQL](/how-to/run-sql). See also [Tables and RLS](/how-to/tables-and-rls).

## CLI

The CLI has no storage commands. Use the panel, supabase-js or the API.

## supabase-js

```js
const storage = supabase.storage

// Buckets (service_role key, or a user with a policy on storage.buckets)
await storage.createBucket('avatars', { public: true, fileSizeLimit: '5MB', allowedMimeTypes: ['image/*'] })
await storage.updateBucket('avatars', { public: false })
await storage.listBuckets()
await storage.emptyBucket('avatars')
await storage.deleteBucket('avatars')

// Files
const files = storage.from('avatars')
await files.upload('ada/face.png', file, { contentType: 'image/png', cacheControl: '3600', upsert: false })
await files.update('ada/face.png', newFile)                    // replace
const { data } = await files.download('ada/face.png')
await files.list('ada', { limit: 100, offset: 0, sortBy: { column: 'name', order: 'asc' }, search: 'fa' })
await files.move('ada/face.png', 'ada/me.png')
await files.copy('ada/me.png', 'ada/me-2.png')
await files.move('ada/me.png', 'ada/me.png', { destinationBucket: 'archive' })
await files.remove(['ada/me-2.png'])
await files.exists('ada/me.png')
```

`list` returns folders first, then files. A folder entry has `id: null`.

### Public and signed URLs

```js
// Public bucket: no key needed, the URL is stable
const { data } = files.getPublicUrl('ada/face.png', { download: 'ada.png' })

// Private bucket: a signed URL, valid for 60 seconds here
const { data: s } = await files.createSignedUrl('ada/face.png', 60, { download: true })
const { data: many } = await files.createSignedUrls(['a.png', 'b.png'], 3600)     // up to 1000 paths

// Upload with no login: sign the upload first (needs INSERT rights), valid for 2 hours
const { data: up } = await files.createSignedUploadUrl('ada/new.png')
await files.uploadToSignedUrl('ada/new.png', up.token, file)
```

A signed URL is tied to one object and carries its own proof (no `apikey` needed). A token for another path fails. A download token cannot upload.
The longest life of a signed URL is 10 years. A paths list entry the caller cannot read gets an error and `signedUrl: null`.
Signed URLs use the JWT secret of the project. When you rotate the secret, every signed URL stops working.

## API

Use `$URL` for `<project url>/storage/v1`, and send `apikey` and `Authorization` with the key you chose.

```sh
URL=<project url>/storage/v1
K=<anon key, user token or service_role key>
H=(-H "apikey: $K" -H "Authorization: Bearer $K")

# Create a bucket
curl -X POST "$URL/bucket" "${H[@]}" -H "Content-Type: application/json" \
  -d '{"id":"avatars","name":"avatars","public":true,"file_size_limit":5242880,"allowed_mime_types":["image/*"]}'

# Upload (raw body). Add -H "x-upsert: true" to replace an existing file.
curl -X POST "$URL/object/avatars/ada/face.png" "${H[@]}" -H "Content-Type: image/png" --data-binary @face.png

# Download: private (with key), public (no key)
curl "$URL/object/authenticated/avatars/ada/face.png" "${H[@]}" -o face.png
curl "$URL/object/public/avatars/ada/face.png" -o face.png

# List
curl -X POST "$URL/object/list/avatars" "${H[@]}" -H "Content-Type: application/json" \
  -d '{"prefix":"ada","limit":100,"offset":0,"sortBy":{"column":"name","order":"asc"},"search":""}'

# Move and copy
curl -X POST "$URL/object/move" "${H[@]}" -H "Content-Type: application/json" \
  -d '{"bucketId":"avatars","sourceKey":"ada/face.png","destinationKey":"ada/me.png"}'
curl -X POST "$URL/object/copy" "${H[@]}" -H "Content-Type: application/json" \
  -d '{"bucketId":"avatars","sourceKey":"ada/me.png","destinationKey":"ada/me-2.png","destinationBucket":"archive"}'

# Delete
curl -X DELETE "$URL/object/avatars" "${H[@]}" -H "Content-Type: application/json" -d '{"prefixes":["ada/me-2.png"]}'

# Signed download URL (the answer has "signedURL": "/object/sign/...?token=...")
curl -X POST "$URL/object/sign/avatars/ada/face.png" "${H[@]}" -H "Content-Type: application/json" -d '{"expiresIn":3600}'
curl "$URL/object/sign/avatars/ada/face.png?token=<token>" -o face.png      # no key

# Empty and delete a bucket
curl -X POST "$URL/bucket/avatars/empty" "${H[@]}"
curl -X DELETE "$URL/bucket/avatars" "${H[@]}"
```

To open the signed URL, put `<project url>/storage/v1` in front of the `signedURL` value.

Other routes: `GET /object/info/<bucket>/<path>` (metadata), `HEAD` and `Range` on downloads, `PUT /bucket/<id>` (update), `GET /bucket` (list).
For images, see [Image transforms](/how-to/image-transforms). For big files, see [Resumable uploads](/how-to/resumable-uploads).

### Downloads and safety

- A download has `ETag` and `Cache-Control` headers. Default `Cache-Control` is `max-age=3600`.
- Add `?download=name.png` to force a download with a file name.
- HTML, SVG and XML files carry `Content-Security-Policy: sandbox`. Every download carries `X-Content-Type-Options: nosniff`.

### Panel admin API

The panel uses `/api/admin/projects/<ref>/storage/...` with an admin token. See [Admin tokens](/how-to/admin-tokens) and [Admin API](/how-to/admin-api).

## Check it worked

1. Upload a file with the panel. It shows in the list with its size.
2. Public bucket: `curl -I <public URL>` answers `200`.
3. Private bucket: the same call without a key answers `404`. The signed URL answers `200`.
4. As a signed-in user, upload to the folder of another user. The call must fail with `403`.

## If it fails

| Symptom | Cause and fix |
|---|---|
| `new row violates row-level security policy` (`403`) | No policy allows the caller. Add a policy, or use the `service_role` key on a server. |
| `The resource already exists` (`409`) | The path is taken. Use `upsert: true` or `files.update`. |
| `413` | The file is above the bucket or the global limit. Change the limit, or use [Resumable uploads](/how-to/resumable-uploads) for large files below the limit. |
| `415`, `mime type ... is not supported` | The bucket restricts MIME types. Send an allowed `contentType`. |
| `The file_size_limit exceeds the global limit` | A bucket limit cannot be above the global limit. Raise the global limit first. |
| `Bucket not found` (`404`) | Wrong bucket id, or no `SELECT` policy on `storage.buckets` for this caller. |
| Public URL answers `404` | The bucket is not public, or the file does not exist. |
| Signed URL answers `401` | It expired, was changed, or belongs to another path. Make a new one. |
| Bucket refuses delete | The bucket has files. Empty it first. |
| `Invalid object name: ...` | The name has an empty, `.` or `..` segment, a control character, bad UTF-8, or more than 1024 bytes. |
| `/storage/v1/s3/...` answers `501` | The S3 protocol is not available. |
