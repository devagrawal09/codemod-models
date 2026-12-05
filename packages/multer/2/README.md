# @codemod-models/multer-2

multer 2: who decides each field the upload middleware puts on `req.file` / `req.files`, by configuration.

`multer().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`).
multer has no sink of its own; its facts are one `requestFields` table (see `docs/security-models/DESIGN.md`):

| Field | No options (MemoryStorage) | `dest` | `storage: memoryStorage()` | `storage: diskStorage({ destination, filename })` | another `storage` |
| --- | --- | --- | --- | --- | --- |
| `originalname` | sender, one name | sender, one name | sender, one name | sender, one name | sender, one name |
| `fieldname`, `mimetype`, `encoding` | sender | sender | sender | sender | sender |
| `buffer` (content) | sender | absent | sender | absent | sender |
| `filename` | absent | server (random hex) | absent | what `filename` hands back; random hex without it | sender |
| `destination` | absent | server | absent | what `destination` hands back; `os.tmpdir()` without it | sender |
| `path` | absent | server | absent | `join(destination, filename)`: the worse of the two | sender |

"Sender, one name": busboy, under multer, cuts the sender's file name to its last segment and empties `.` and
`..`, so as a path it stays in its folder but can name any file there. With `preservePath: true` it is the sender's
as written. `fileFilter` (a policy on the declared type and name) and `limits` are not facts.

The taint concept reads the `filename` and `destination` functions as flows (`taint().requestFields()`): a name built
from `file.originalname` with no sanitizer is the sender's; a name from an allow-list `replace` joined to other text is
the server's. Verified against multer 2.5.0 and busboy 1.6.0; see `docs/security-models/verification/multer.json`.

multer is below the cut of `LIBRARIES.md` (path pool, 14.7); Dev approved this model as an exception (rule 10).
It knows only multer.
