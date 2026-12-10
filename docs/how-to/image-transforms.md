# Image transforms

Resize and crop stored images on the fly, with a URL or with the `transform` option of supabase-js.

## Before you start

- A bucket with images. See [Buckets and files](/how-to/buckets-and-files).
- Supported sources: JPEG, PNG, GIF and WebP.
- A transform needs no setup and no switch. It is on for every project.

Output type:

| Source | Output |
|---|---|
| JPEG | JPEG. The EXIF rotation of the photo is applied. |
| PNG | PNG |
| GIF | GIF, first frame only (read from the code, no test) |
| WebP | PNG. kilerstack reads WebP but cannot write it. |

There is no AVIF or WebP output. The `format` option accepts `origin` only.

Limits:

| Limit | Value |
|---|---|
| Width or height of the result | 1 to 2500 pixels |
| Size of the source file | 25 MiB |
| Size of the source image | 25 megapixels |
| Transforms at the same time | 2 (set `KILERSTACK_STORAGE_RENDER_CONCURRENCY`, 1 to 32) |

## The three routes

| Route | Key needed | Use for |
|---|---|---|
| `/storage/v1/render/image/public/<bucket>/<path>` | none | Public buckets. Works in an `<img>` tag. |
| `/storage/v1/render/image/authenticated/<bucket>/<path>` | `apikey` and a user token | Private files. The caller needs a `SELECT` policy. |
| `/storage/v1/render/image/sign/<bucket>/<path>?token=...` | none (the token is the proof) | Private files, shared by link |

## Options

| Option | Values | Default |
|---|---|---|
| `width` | 1 to 2500 | none |
| `height` | 1 to 2500 | none |
| `resize` | `cover`, `contain`, `fill` | `cover` |
| `quality` | 20 to 100. Applies to JPEG only. | 80 |
| `format` | `origin` | `origin` |

Give `width`, `height` or both. A request with neither is refused, even when it has `quality`.

How the sizes work:

- **One side only:** the other side follows the aspect ratio.
- **`cover`:** the image fills the box. kilerstack cuts the extra part from the centre.
- **`contain`:** the whole image fits inside the box. The aspect ratio stays.
- **`fill`:** the image is stretched to the box. The aspect ratio is lost.
- **Never larger:** the image is never made bigger than the source. `width=1000` on a 400 pixel image returns 400 pixels.

Example for a 400 × 200 source:

| Query | Result |
|---|---|
| `width=100` | 100 × 50 |
| `width=100&height=100` | 100 × 100, cut from the centre |
| `width=100&height=100&resize=contain` | 100 × 50 |
| `width=100&height=100&resize=fill` | 100 × 100, stretched |
| `width=1000` | 400 × 200 |

## supabase-js

```js
// Public bucket
const { data } = supabase.storage.from('avatars')
  .getPublicUrl('ada/face.jpg', { transform: { width: 200, height: 200, resize: 'cover', quality: 70 } })
// data.publicUrl -> .../storage/v1/render/image/public/avatars/ada/face.jpg?width=200&height=200&resize=cover&quality=70

// Private bucket: bytes, with the user token (needs a SELECT policy)
const { data: blob } = await supabase.storage.from('private').download('ada/face.jpg', { transform: { width: 80 } })

// Private bucket: a signed URL that carries the transform
const { data: s } = await supabase.storage.from('private')
  .createSignedUrl('ada/face.jpg', 3600, { transform: { width: 60, height: 60, resize: 'contain' } })
// s.signedUrl -> .../storage/v1/render/image/sign/private/ada/face.jpg?token=...
```

The options of a signed URL are inside the token. Nobody can ask for another size. A `width` that you add to the query is ignored.

## API

```sh
# Public
curl "<project url>/storage/v1/render/image/public/avatars/ada/face.jpg?width=200&height=200" -o small.jpg

# Authenticated
curl "<project url>/storage/v1/render/image/authenticated/private/ada/face.jpg?width=80" \
  -H "apikey: <anon key>" -H "Authorization: Bearer <user token>" -o small.jpg

# Signed: make the URL, then fetch it with no key
curl -X POST "<project url>/storage/v1/object/sign/private/ada/face.jpg" \
  -H "apikey: <key>" -H "Authorization: Bearer <key>" -H "Content-Type: application/json" \
  -d '{"expiresIn":3600,"transform":{"width":60,"height":60,"resize":"contain"}}'
```

The last call answers `{"signedURL":"/render/image/sign/private/ada/face.jpg?token=..."}`. Put `<project url>/storage/v1` in front of it.

Add `?download=name.jpg` to get `Content-Disposition: attachment`.

## Cache

- The answer has an `ETag`. It changes with the source file and with the options. A repeat request with `If-None-Match` gets `304`.
- `Cache-Control` is the value saved with the object, or `max-age=3600`.
- kilerstack renders each request again and keeps no copy. Put a CDN or the browser cache in front for busy pages.

## Panel

The panel has no transform setting.

## CLI

The CLI has no command for transforms.

## Check it worked

1. Open the `getPublicUrl` result in a browser. The image has the size you asked for.
2. `curl -I` the URL. You see `content-type: image/jpeg` (or `image/png`) and an `etag`.
3. Repeat with `-H 'If-None-Match: <etag>'`. The answer is `304`.

## If it fails

| Symptom | Cause and fix |
|---|---|
| `400` `Give a width, a height or both` | The query has no `width` and no `height`. |
| `400` `Invalid width: use a whole number from 1 to 2500` | The number is out of range or not a whole number. Same for `height`, and for `quality` (20 to 100). |
| `400` `Invalid resize: use cover, contain or fill` | Use one of the three values. |
| `400` `Invalid format: only origin is supported` | Remove `format`, or use `origin`. |
| `400` `This object is not an image that can be transformed` | The file is not JPEG, PNG, GIF or WebP. |
| `400` `The image is damaged` | The file cannot be decoded. |
| `400` `This signed URL has no image transform` | The token came from a plain `createSignedUrl`. Make it again with `transform`. |
| `401` on a signed URL | The token expired, or the path differs from the one signed. |
| `404` | The file does not exist, or the bucket is private and you used the `public` route. |
| `422` `The image is too large to transform` | The file is above 25 MiB. Use a smaller source. |
| `422` `The image has too many pixels to transform` | The image is above 25 megapixels. Resize it before upload. |
| `429` `Too many image transforms at the moment` | Two transforms were running for more than 15 seconds. Retry after `Retry-After` (5 seconds), or raise `KILERSTACK_STORAGE_RENDER_CONCURRENCY`. |
