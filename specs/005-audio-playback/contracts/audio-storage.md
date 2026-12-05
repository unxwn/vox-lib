# Contract: Audio storage

**Feature**: `specs/005-audio-playback/` | **Date**: 2026-11-23

What the application may ask of the storage that holds recordings, and what it may not. It is a
separate interface from `ICoverStorage` by a decision `docs/ARCHITECTURE.md` section 4 already
records: a cover is public, cacheable and indexable, a recording is private, signed and never
cached, and one interface serving both would have to be told on every call which it was holding.

## The interface

`VoxLib.Model/Storage/IAudioStorage.cs`. Implemented once, by `S3AudioStorage` in
`VoxLib.Platform/Storage/`, against SeaweedFS in development and Cloudflare R2 in production.

```csharp
public interface IAudioStorage
{
    /// A presigned GET for one recording, valid for `lifetime`.
    /// Pure computation over credentials and the clock: touches no network and cannot fail
    /// because storage is slow. The caller supplies the lifetime; the adapter does not own
    /// the rule (RecordingGrant.Lifetime, 15 minutes).
    Uri SignedUrl(string recordingKey, TimeSpan lifetime);

    /// When a recording was last stored, or null when it is not. Used by seeding, never by a
    /// read path.
    Task<DateTimeOffset?> StoredAtAsync(string recordingKey, CancellationToken cancellationToken);

    /// Stores one recording. Used by seeding, never by a read path.
    Task PutAsync(
        string recordingKey,
        Stream content,
        string contentType,
        CancellationToken cancellationToken);

    /// False when no ServiceUrl is configured; the grant endpoint then answers 503.
    bool IsConfigured { get; }
}
```

The absences are the contract, as they are for covers:

- **No public URL.** There is no way to ask for an unsigned address, so no caller can produce one
  by mistake.
- **No `GetAsync`.** The API never reads recording bytes (Principle III). Storage serves them to
  the browser directly.
- **No delete, no list.** Nothing in this feature removes or enumerates a recording. Ingestion is
  out of scope, and an interface that can already do it is how an out-of-scope feature arrives by
  accident.
- **No bucket administration.** The bucket and its privacy are configured outside the
  application, because every provider does it differently (R2 dashboard, SeaweedFS identity file).

## Configuration

Section `Audio`, bound to `AudioStorageOptions` in `VoxLib.Platform/Storage/`.

| Key             | Development (`appsettings.Development.json`) | Production                                   |
| --------------- | -------------------------------------------- | -------------------------------------------- |
| `ServiceUrl`    | `http://localhost:9000`                      | `https://<account>.r2.cloudflarestorage.com` |
| `Bucket`        | `vox-lib-audio`                              | the audio bucket                             |
| `AccessKey`     | `voxlib`                                     | R2 token, **Object Read only** on that bucket |
| `SecretKey`     | `voxlibsecret`                               | from the secret store                        |
| `ForcePathStyle`| `true`                                       | `false`                                      |
| `SeedDirectory` | `../../../.dev-recordings` (from the API's content root) | empty                            |

`appsettings.json` carries the section with empty values, as it does for `Covers`.

There is no `PublicBaseUrl`, unlike covers: R2 honours presigned URLs only on its S3 endpoint, not
on a custom domain or `r2.dev`, so the address that signs is the address the browser fetches.

## Behaviour the implementation must have

1. **Protocol from the configured scheme.** `GetPreSignedUrlRequest.Protocol` is set from
   `new Uri(ServiceUrl).Scheme`. AWSSDK.S3 4.1.2 otherwise writes `https://` into the URL even for
   an `http://` endpoint (research R2, reproduced).
2. **Key passed through untouched.** The key is opaque. The adapter neither builds nor parses it.
3. **No signing without configuration.** With an empty `ServiceUrl` the constructor logs a warning
   and `IsConfigured` is false, as `S3CoverStorage` does; the API still starts and serves the
   catalogue.
4. **Objects carry `Content-Type: audio/mpeg` and `Cache-Control: no-store`.** `PutAsync` sets
   both from its arguments and a constant respectively. Safari refuses media with a generic type;
   `no-store` keeps chapters out of the browser's HTTP cache (FR-013).
5. **Singleton.** One S3 client, one connection pool, as for covers.

## Object layout

```
vox-lib-audio/
└── recordings/
    ├── 0193f6c2-…-….mp3      one object per chapter, key stored in chapters.recording_key
    └── …
```

## Privacy of the bucket

| Environment | How the bucket is private                                                         |
| ----------- | --------------------------------------------------------------------------------- |
| Development | `.devcontainer/seaweedfs-s3.json`: `anonymous` has `Read:vox-lib-covers` only     |
| Production  | R2 bucket with no public access, no custom domain, no `r2.dev` subdomain          |

Verified, not assumed, by the quickstart: an unsigned GET of a recording answers `403` while an
unsigned GET of a cover answers `200`; a signed GET answers `200`, and `206` with a `Range`
header; the same signed GET after its lifetime answers `403`.

## Seeding

`RecordingSeeder` (`VoxLib.Dal/Seed/`), run at startup after `CoverSeeder`:

- does nothing when `SeedDirectory` is empty or missing;
- for every `*.mp3` under it, derives the key from the path relative to the directory and uploads
  it if `StoredAtAsync` says it is absent or older than the file, so a regenerated chapter
  replaces its stored copy;
- logs and stops at the first storage failure, as `CoverSeeder` does, so an unreachable store
  never prevents the catalogue from serving;
- is cleared out of every test fixture's configuration, so a local `dotnet test` never uploads
  177 MB.
