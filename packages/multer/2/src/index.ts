import type { FieldCallback, LibrarySecurity } from "@codemod-models/security-facts-1";

/** `diskStorage({ filename })`: a function of `(req, file, cb)` that calls `cb(null, name)`; without one, 16 random bytes in hex. */
const FILENAME: FieldCallback = { fn: { arg: 0, option: "filename" }, file: 1, done: 2, result: 1, otherwise: "server" };
/** `diskStorage({ destination })`: a folder, or a function that calls `cb(null, folder)`; without one, `os.tmpdir()`. */
const DESTINATION: FieldCallback = { fn: { arg: 0, option: "destination" }, file: 1, done: 2, result: 1, otherwise: "server" };

const SECURITY: LibrarySecurity = {
  library: {
    name: "multer",
    ecosystem: "npm",
    modules: ["multer"],
    modeledFor: "2.x",
  },
  requestFields: [
    {
      api: "default",
      under: ["file", "files"],
      fields: {
        fieldname: "client",
        originalname: "client-name",
        encoding: "client",
        mimetype: "client",
        size: "server",
        buffer: "client",
        path: "absent",
        filename: "absent",
        destination: "absent",
      },
      options: [
        {
          arg: { arg: 0, option: "preservePath" },
          equals: true,
          fields: { originalname: "client" },
          note: "the parser keeps the directories the sender wrote in the file name",
        },
        {
          arg: { arg: 0, option: "dest" },
          fields: { buffer: "absent", path: "server", filename: "server", destination: "server" },
          note: "DiskStorage in this folder with a random hex name",
        },
        {
          arg: { arg: 0, option: "storage" },
          fields: { buffer: "client", path: "client", filename: "client", destination: "client" },
          note: "a storage engine the model does not know: what it sets is read as the sender's",
        },
        {
          arg: { arg: 0, option: "storage" },
          is: "memoryStorage()",
          fields: { buffer: "client", path: "absent", filename: "absent", destination: "absent" },
        },
        {
          arg: { arg: 0, option: "storage" },
          is: "diskStorage()",
          fields: { buffer: "absent", filename: [FILENAME], destination: [DESTINATION], path: [DESTINATION, FILENAME] },
          note: "`path` is `path.join(destination, filename)`",
        },
      ],
      note: "`single(name)` sets `req.file`; `array`, `any` and `fields` set `req.files` (an array, or an object of arrays by field name); text fields go to `req.body`",
    },
  ],
  inert: [
    "default",
    "diskStorage",
    "memoryStorage",
    "MulterError",
    "default().single",
    "default().array",
    "default().fields",
    "default().any",
    "default().none",
  ],
};

/**
 * multer 2: multipart/form-data middleware. It knows only multer. It calls no sink of its own; what it
 * models is who decides each field it puts on `req.file` / `req.files`:
 *
 * - the sender: `fieldname`, `mimetype` (declared, not checked), `encoding`, `buffer` (the content, with
 *   `memoryStorage()` or no storage option), and `originalname`, which the parser (busboy) has already cut
 *   to its last segment and emptied when it was `.` or `..`, unless `preservePath: true`;
 * - the server: `path`, `filename` and `destination` with `dest` (random hex names in that folder) and with
 *   `diskStorage()` without functions; with `diskStorage({ destination, filename })`, whatever those
 *   functions hand to their callback, which the taint concept reads like any other flow.
 *
 * `fileFilter` decides whether a file is accepted from its declared type and name: a content-type policy,
 * not a path sanitizer, so it is not a fact. `limits` bounds sizes and counts only.
 */
export function multer() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default multer;
