// Opt-in, local Git provenance; no source copies or install/finalizer side effects.
export const ROUNDTRIP_PATH = ".next-to-start-roundtrip.json";
export const ROUNDTRIP_SNAPSHOT = String.raw`
const fs = require("node:fs");
const {execFileSync} = require("node:child_process");
const {createHash} = require("node:crypto");
const [phase, app, expected] = process.argv.slice(1);
const marker = ".next-to-start-roundtrip.json";
const generated = new Set([".next", ".output", "dist", ".tanstack", ".vite", ".nitro"]);
const omitted = path => path.split("/").includes("node_modules") || [...generated].some(name => {
  const target = (app === "." ? "" : app + "/") + name;
  return path === target || path.startsWith(target + "/");
});
const fail = reason => { throw Error("Round-trip provenance refused: " + reason); };
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => execFileSync("git",args,{maxBuffer:32*1024*1024,env:{...process.env,GIT_OPTIONAL_LOCKS:"0"}});
const str = bytes => new TextDecoder("utf-8",{fatal:true}).decode(bytes);
const safe = path => path && path.split("/").every(p => p && p !== "." && p !== ".." && p.toLowerCase() !== ".git" && !/[\\:\u0000-\u001f\u007f]/.test(p));
if ((app !== "." && !safe(app)) || str(git("rev-parse","--show-prefix")).trim() !== "") fail("use the Git root and a confined app");
if (fs.existsSync(marker) || fs.readdirSync(".").includes(marker)) fail("a round-trip manifest already exists");
const baseCommit = str(git("rev-parse","--verify","HEAD")).trim();
if (!/^[a-f0-9]{40}$/.test(baseCommit) || expected && expected !== baseCommit) fail("HEAD is not the expected original commit");
if (str(git("diff","--cached","--name-only","-z",baseCommit))) fail("the Git index differs from HEAD");
const root = new Map();
for (const line of str(git("ls-tree","-rz","--full-tree",baseCommit)).split("\0").filter(Boolean)) {
  const parts = /^([0-9]+) blob ([a-f0-9]{40})\t([^\t]+)$/.exec(line);
  const path = parts?.[3];
  if (!parts || !safe(path) || !["100644","100755"].includes(parts[1]) || omitted(path) || path === marker) fail("non-regular, ignored-build or unsupported tracked path");
  root.set(path,{sha:parts[2],mode:parts[1]});
}
const files=[]; let total=0;
function walk(parent) {
  for (const name of fs.readdirSync(parent||".")) {
    if (!parent && name === ".git") continue;
    const path = parent ? parent+"/"+name : name;
    if (!safe(path)) fail("unsupported physical path");
    const s = fs.lstatSync(path);
    if (omitted(path) && s.isDirectory()) continue;
    if (s.isDirectory()) {walk(path);continue;}
    if (!s.isFile() || s.nlink!==1 || omitted(path)) fail("unexpected non-regular or hard-linked path: "+path);
    if (files.length >= 6000 || total+s.size>256*1024*1024) fail("inventory exceeds 6,000 files or 256 MiB");
    const source=root.get(path), mode=s.mode&0o100 ? "100755":"100644";
    if (phase === "before" && (!source || mode !== source.mode)) fail("unexpected or mode-changed path: "+path);
    const bytes=fs.readFileSync(path);
    if (phase === "before" && !bytes.equals(git("cat-file","blob",source.sha))) fail("worktree bytes differ from Git: "+path);
    files.push({path,mode,sha256:digest(bytes)}); total+=s.size;
  }
}
walk("");
if (phase === "before" && files.length !== root.size) fail("original Git files are missing");
files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
process.stdout.write(JSON.stringify({schemaVersion:1,direction:"next-16-to-tanstack-start-1",app,baseCommit,files}));
`;
