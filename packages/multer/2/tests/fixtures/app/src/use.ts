import multer from "multer";
import * as m from "multer";

// No options: MemoryStorage.
const memoryDefault = multer();
memoryDefault.single("avatar");

// `dest`: DiskStorage with random hex names.
const toFolder = multer({ dest: "uploads/" });
toFolder.array("photos", 4);

// `storage: memoryStorage()`.
const inMemory = multer({ storage: multer.memoryStorage() });
inMemory.fields([{ name: "a" }, { name: "b", maxCount: 2 }]);

// `diskStorage()` without functions: os.tmpdir() and random hex names.
const plainDisk = m.diskStorage({});
const viaPlainDisk = multer({ storage: plainDisk });
viaPlainDisk.any();

// The file name is the sender's: one name, no directories.
const named = multer({
  storage: multer.diskStorage({
    destination: "uploads/",
    filename: (req, file, cb) => cb(null, file.originalname),
  }),
});
named.none();

// A timestamp, then an allow-list replace that keeps `.`, joined with "-".
const stamped = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, "/srv/uploads");
  },
  filename: (req, file, cb) => {
    const suffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const safe = file.originalname.replace(/[^a-zA-Z0-9.]/g, "_");
    cb(null, suffix + "-" + safe);
  },
});
multer({ storage: stamped });

// An allow-list replace with no `.` and no separator.
function cleanName(req: unknown, file: { originalname: string }, cb: (e: Error | null, n?: string) => void) {
  cb(null, file.originalname.replace(/[^\w-]/g, ""));
}
multer({ storage: multer.diskStorage({ filename: cleanName }) });

// An allow-list replace that keeps `.`, used alone: the name can still be `..`.
multer({ storage: multer.diskStorage({ filename: (req, file, cb) => cb(null, file.originalname.replace(/[^a-z0-9.]/gi, "")) }) });

// The folder comes from the request.
multer({ storage: multer.diskStorage({ destination: (req: any, file, cb) => cb(null, req.body.folder) }) });

// `preservePath`: the sender's directories stay in `originalname`.
multer({ dest: "uploads/", preservePath: true });

// A storage engine of the application.
const custom = { _handleFile() {}, _removeFile() {} };
multer({ storage: custom });

// Options that are not in reach.
export function make(options: object) {
  return multer(options);
}

// A lookalike: not the library.
function diskStorage(options: object) {
  return options;
}
diskStorage({ filename: "x" });
