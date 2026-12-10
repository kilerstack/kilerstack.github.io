# Resumable uploads

Upload large files in chunks with the TUS protocol, and continue after a broken connection.

## Before you start

- A bucket and a policy that lets the caller upload. See [Buckets and files](/how-to/buckets-and-files).
- The file must fit the limit of the bucket and the global limit (default 50 MB, up to 5 GB). Raise the global limit under **Storage > Settings** when you need more.
- A TUS client, such as `tus-js-client`. kilerstack speaks TUS 1.0.0.

Endpoint:

```text
<project url>/storage/v1/upload/resumable
```

What the server supports:

| Item | Value |
|---|---|
| Version | `Tus-Resumable: 1.0.0`. Any other value gets `412`. |
| Extensions | `creation`, `creation-with-upload`, `expiration`, `termination` |
| Not supported | `Upload-Defer-Length`, concatenation, checksums |
| Life of an upload | 24 hours from its creation |
| Max size | The bucket limit, or the global limit when lower (`Tus-Max-Size` in the `OPTIONS` answer) |
| Where chunks wait | `<data dir>/storage/<ref>/.tus`. The object appears when the last chunk arrives. |

Who can use an upload: the same caller that created it (same role and user). Another caller gets `403`.

The panel uses a normal single-request upload. TUS is for your own app. The CLI has no TUS command.

## Metadata

Send these keys in `Upload-Metadata`. The client encodes the values.

| Key | Required | Meaning |
|---|---|---|
| `bucketName` | yes | The bucket |
| `objectName` | yes | The path in the bucket, such as `ada/video.mp4` |
| `contentType` | no | The MIME type. When empty, kilerstack guesses it from the file extension. |
| `cacheControl` | no | The cache setting saved with the object |

Send these headers with the request:

| Header | Meaning |
|---|---|
| `Authorization: Bearer <user token>` | The user. A `service_role` key also works on a server. |
| `apikey: <anon key>` | The project key |
| `x-upsert: true` | Replace an existing object. Without it, an existing path gets `409`. |

## API: tus-js-client

```js
import * as tus from 'tus-js-client'

function uploadFile(file, bucket, objectName, accessToken) {
  return new Promise((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint: `${PROJECT_URL}/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${accessToken}`,
        apikey: ANON_KEY,
        'x-upsert': 'false',
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,   // lets you upload the same file again later
      metadata: { bucketName: bucket, objectName, contentType: file.type, cacheControl: '3600' },
      chunkSize: 6 * 1024 * 1024,         // any size works; the server sets none
      onError: reject,
      onProgress: (sent, total) => console.log(`${((sent / total) * 100).toFixed(0)}%`),
      onSuccess: () => resolve(upload.url),
    })
    // Continue an earlier upload of the same file when one exists
    upload.findPreviousUploads().then((previous) => {
      if (previous.length) upload.resumeFromPreviousUpload(previous[0])
      upload.start()
    })
  })
}
```

Notes:

- `uploadDataDuringCreation: true` sends the first chunk with the create call (`creation-with-upload`).
- Choose a chunk size below any body limit of a proxy in front of kilerstack. The server sets no chunk size of its own.
- In a browser, `tus-js-client` keeps its resume data in `localStorage`. In Node.js, give the client your own `urlStorage`.
- Use the token of the signed-in user. The policies of that user decide, as for a normal upload.

Policy needed for a user who uploads into a folder named like the user id:

```sql
create policy "up insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'big' and (storage.foldername(name))[1] = (select auth.uid()::text));
-- With x-upsert: true the user also needs an UPDATE policy on the same condition.
```

## API: raw calls

The steps below show what a client does. They help to debug.

```sh
URL=<project url>/storage/v1/upload/resumable
AUTH=(-H "apikey: <anon key>" -H "Authorization: Bearer <user token>" -H "Tus-Resumable: 1.0.0")
b64() { printf %s "$1" | base64; }

# 1. Create. The answer is 201 with a Location header.
curl -i -X POST "$URL" "${AUTH[@]}" \
  -H "Upload-Length: $(wc -c < big.bin)" \
  -H "Upload-Metadata: bucketName $(b64 big),objectName $(b64 ada/big.bin),contentType $(b64 application/octet-stream)"
# Location: resumable/<id>     (a relative address: URL + that id)

# 2. Send a chunk at offset 0. The answer is 204 with the new Upload-Offset.
head -c 1000000 big.bin | curl -i -X PATCH "$URL/<id>" "${AUTH[@]}" \
  -H "Content-Type: application/offset+octet-stream" -H "Upload-Offset: 0" --data-binary @-

# 3. After a break: ask where the server is.
curl -I "$URL/<id>" "${AUTH[@]}"          # Upload-Offset: 1000000

# 4. Send the rest from that offset. The last chunk stores the object.
tail -c +1000001 big.bin | curl -i -X PATCH "$URL/<id>" "${AUTH[@]}" \
  -H "Content-Type: application/offset+octet-stream" -H "Upload-Offset: 1000000" --data-binary @-

# Cancel an upload
curl -i -X DELETE "$URL/<id>" "${AUTH[@]}"
```

Rules of the protocol on this server:

- `POST` needs `Upload-Length`. Without it the answer is `400`.
- `PATCH` needs `Content-Type: application/offset+octet-stream`, or the answer is `415`.
- `Upload-Offset` must equal the offset of the server. Otherwise the answer is `409`. Ask with `HEAD` and continue from there.
- A chunk that would go past `Upload-Length` gets `413`.
- A connection that breaks in a chunk keeps the bytes that arrived. The next `HEAD` shows them.
- A file of length 0 is complete at creation.
- After the last chunk, `HEAD` answers `404`. The upload is finished and removed.
- `OPTIONS` answers `204` with the `Tus-*` headers.

## When the checks run

kilerstack checks the upload twice:

1. **At creation:** the size against the limits, the MIME type against the bucket list, and the `INSERT` policy (with `x-upsert`, the `UPDATE` policy too). An error here stops the upload before any byte is sent.
2. **At the last chunk:** the policy again, when the object is stored. A policy that changed meanwhile can still refuse the file.

Expired uploads (older than 24 hours) answer `404`. kilerstack deletes their chunks when a new upload is created.

## Check it worked

1. The progress reaches 100 percent and `onSuccess` runs.
2. The file is in the bucket with the right size and content type:

```js
const { data } = await supabase.storage.from('big').info('ada/big.bin')   // data.size, data.contentType
```

3. Break the network in the middle of a large upload. With `retryDelays` set, the client continues from the saved offset and the file arrives whole.

## If it fails

| Symptom | Cause and fix |
|---|---|
| `412` `Tus-Resumable must be 1.0.0` | The client speaks another TUS version. Use a TUS 1.0.0 client. |
| `400` `Upload-Length is required` | The client used a deferred length. Give the full size at creation. |
| `400` `Upload-Metadata needs bucketName and objectName` | Add both keys to `metadata`. |
| `403` at creation | No policy allows the caller to upload to this path. Fix the policy. |
| `403` `This upload belongs to another caller` | A different user or key tries to continue the upload. Use the same token. |
| `404` `Bucket not found` | Wrong `bucketName`. |
| `404` `Upload not found or expired` | The upload is older than 24 hours, was finished, or was cancelled. Start again. |
| `409` at creation | The object exists and `x-upsert` is not `true`. |
| `409` `Upload-Offset does not match the server` | The client is out of step. Send `HEAD`, then continue from `Upload-Offset`. |
| `413` at creation | The file is above the bucket or the global limit. Raise the limit in **Storage > Settings**, or lower the bucket limit. |
| `413` `The chunk is longer than the declared Upload-Length` | The client sent more bytes than it announced. |
| `415` `mime type ... is not supported` | The bucket restricts MIME types. Set an allowed `contentType`. |
| `415` `Content-Type must be application/offset+octet-stream` | A `PATCH` has the wrong content type. |
| The upload restarts from 0 every time | The client lost its saved URL. Use `findPreviousUploads` in a browser, or a `urlStorage` in Node.js. |
