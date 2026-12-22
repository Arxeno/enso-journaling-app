# The `.enso` archive, version 1

Ensō's only backup: the whole journal in one encrypted file. This page is enough to
open one without the app. There is no way in without the password.

| Bytes | What |
| --- | --- |
| 0–3 | `ENSO` in ASCII |
| 4 | Version, 1 |
| 5, 6, 7 | scrypt cost: log2 N (14), r (8), p (1) |
| 8–23 | scrypt salt |
| 24–35 | AES-GCM nonce |
| 36–51 | Password check |
| 52– | Encrypted contents, ending in the 16-byte GCM tag |

1. Normalise the password to Unicode NFKC and encode it as UTF-8.
2. scrypt with the salt and cost above, 48 bytes out. The first 32 are the AES-256 key.
   The last 16 equal bytes 36–51 when the password is right.
3. AES-256-GCM decrypt from byte 52, with bytes 0–51 as additional authenticated data.

The contents are UTF-8 JSON:

```json
{
  "format": 1,
  "madeAt": "2026-12-22T09:30:00+07:00",
  "entries": [
    {
      "id": "UUID v7",
      "day": "2026-12-22",
      "createdAt": "2026-12-22T07:12:03+07:00",
      "updatedAt": "2026-12-22T07:20:41+07:00",
      "body": "light Markdown, exactly as typed",
      "mood": 4,
      "deletedAt": null
    }
  ],
  "settings": { "theme": "sumi" }
}
```

`mood` runs from 1 (storm) to 5 (clear), or is null. `deletedAt` is set for fallen
leaves. Tags and word counts are worked out from the text. The app lock, its PIN and
which entry was being written are never included.

Bringing an archive back matches entries by `id`. The later `updatedAt` wins, and
nothing already on the phone is removed. Settings already chosen there stay.
