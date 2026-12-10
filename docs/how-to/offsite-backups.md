# Copy backups to an S3 bucket

Send every backup to a bucket on another provider, so one lost disk does not lose your data.

## Before you start

- Local backups live on the server's disk. A lost disk loses them. Read [Back up and restore a project](/how-to/backups) first.
- You need an S3-compatible bucket: Cloudflare R2, AWS S3 or MinIO.
- You need an access key that can **write, read and delete** in that bucket. Retention needs the delete right.
- Use a key for this bucket only.
- You can set the bucket in the server environment only. The panel has no screen for it.

## 1. Create the bucket and key (Cloudflare R2)

1. Create a bucket, for example `my-backups`.
2. Create an API token with **Object Read & Write** on that bucket.
3. Note the account endpoint, the access key ID and the secret access key.

## 2. Set the environment

Add these lines to the server's environment file (for example `/etc/kilerstack/env`). See [Deploy to a server](/guide/deploy).

```sh
KILERSTACK_BACKUP_S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com
KILERSTACK_BACKUP_S3_BUCKET=my-backups
KILERSTACK_BACKUP_S3_ACCESS_KEY=<access key id>
KILERSTACK_BACKUP_S3_SECRET_KEY=<secret access key>
KILERSTACK_BACKUP_S3_REGION=auto
KILERSTACK_BACKUP_S3_PREFIX=kilerstack
```

| Variable | Meaning |
|---|---|
| `KILERSTACK_BACKUP_S3_ENDPOINT` | Required. `http(s)://host[:port]` with no path. R2: `https://<account>.r2.cloudflarestorage.com`. AWS: `https://s3.amazonaws.com`. MinIO: `http://host:9000`. |
| `KILERSTACK_BACKUP_S3_BUCKET` | Required. Bucket name. |
| `KILERSTACK_BACKUP_S3_ACCESS_KEY` | Required. |
| `KILERSTACK_BACKUP_S3_SECRET_KEY` | Required. |
| `KILERSTACK_BACKUP_S3_REGION` | Default `auto` (R2). AWS and MinIO: the region, for example `us-east-1`. |
| `KILERSTACK_BACKUP_S3_PREFIX` | Optional. Objects go to `<prefix>/<instance>/<ref>/<file>`. |
| `KILERSTACK_BACKUP_S3_HEADER_TIMEOUT_SEC` | Optional. Seconds to wait for the bucket's answer. Default 60. |

If one of the four required values is empty, off-server copies stay off. There is no error.

Restart kilerstack: `systemctl restart kilerstack`. Project containers keep running.

## 3. Check the settings

```sh
kilerstack backup check
```

The server writes a small object, reads it back, and deletes it.

```
off-server bucket works: wrote, read and deleted a test object
```

The check runs on the server, so it uses the server's environment, not your shell's.

## 4. Back up and look at the result

```sh
kilerstack backup run <ref>
kilerstack backup list <ref>
```

The `OFF-SITE` column shows `yes`. The panel shows the same in **Database > Backups > Off-site**.

## How it works

- kilerstack takes the backup on the local disk first. Then it uploads the database dump and the Storage archive.
- If the upload fails, the local backup stays valid. The server logs the error.
- After each nightly run, kilerstack uploads backups that have no copy yet. It sends at most 20 per run, newest first.
  So when you set a bucket later, your older backups get copied too.
- Retention and `backup delete` remove the bucket copy as well. If the bucket delete fails, the server logs it and the object may stay. Delete it by hand.
- One upload is one PUT request. The S3 limit for that is 5 GiB per file.

## Restore after the disk is lost

If the local files are gone but the server still has its database, kilerstack fetches the files from the bucket.

```sh
kilerstack backup download <id> out.dump      # fetches from the bucket first
kilerstack backup restore <id> --name "Recovered"
```

On a new server:

1. Set the same bucket settings and the same `KILERSTACK_INSTANCE` name.
2. If you still have the meta database, restore it. The backup rows come with it, and the commands above work.
3. If you lost the meta database, no index rows exist. Download the dump from the bucket with any S3 tool.
   Create a project, then run `pg_restore` on the dump. This path is not automated.

## Protect the bucket

- Turn on bucket versioning or object lock. This protects you if an attacker deletes or encrypts the server's copies.
- Do not give the key more rights than this bucket.

## Check it worked

- `kilerstack backup check` prints `off-server bucket works`.
- `kilerstack backup list` shows `yes` in `OFF-SITE` for a new backup.
- The bucket holds `<prefix>/<instance>/<ref>/<timestamp>.dump`.

## If it fails

| Message | Cause and fix |
|---|---|
| `off-server backups are not set (KILERSTACK_BACKUP_S3_ENDPOINT, _BUCKET, _ACCESS_KEY, _SECRET_KEY)` | One of the four required variables is missing. Set it and restart. |
| `s3 endpoint "...": use http(s)://host[:port] without a path` | Remove the path from the endpoint. |
| `write failed (check endpoint, bucket and keys): ...` | The endpoint, bucket name or keys are wrong, or the key cannot write. |
| `read failed: ...` | The key cannot read. |
| `delete failed (the key needs delete rights for retention): ...` | Give the key the delete right. |
| `backup file X is missing and has no off-server copy` | The backup was never uploaded. Restore from another backup. |
| `fetch X from the bucket: ...` | The download failed. Run `backup check`, then retry. |
| `OFF-SITE` stays `-` | The upload failed. Read the server log for `backup upload failed`. Run `backup run --all` to retry. |

Known gap: the panel's backup list footer always shows `Off-server copy: not configured`, even when a bucket is set. Trust the **Off-site** column instead.

See also: [Back up and restore a project](/how-to/backups), [Update and roll back](/how-to/update-and-rollback).
