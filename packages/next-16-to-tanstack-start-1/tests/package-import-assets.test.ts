import assert from "node:assert/strict";
import * as fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import * as path from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { PACKAGE_IMPORT_ASSETS } from "../migration/package-import-assets.ts";

const helpers = new Function("packageFs","nodePath",stripTypeScriptTypes(PACKAGE_IMPORT_ASSETS) +
  "\nreturn {packageImportAssets,copyPackageImportAssets};")(fs,path);
const setup = (dir: string) => {
  const write = (file: string, value: string) => {
    const full = path.join(dir,file);
    fs.mkdirSync(path.dirname(full),{recursive:true});
    fs.writeFileSync(full,value);
  };
  write("package.json", '{"dependencies":{"test-local-package":"1"}}');
  const metadata = {name:"test-local-package",version:"1.0.0",
    imports:{"#set/*":"./fonts/*.json","#opaque":{"node":"./outside.json"},"#cjs/*":"./public/*.cjs",
      "#escape":"./../system.json", "#dynamic":"./dynamic.cjs"},
    exports:{"./font":{"require":"./public/Font.cjs"},"./dynamic":{"require":"./dynamic.cjs"}}};
  const packageDir = "node_modules/test-local-package/";
  write(packageDir+"package.json",JSON.stringify(metadata));
  write(packageDir+"fonts/Font.json",'{"text":"font"}');
  write(packageDir+"public/Font.cjs",'module.exports = require("./chunks/closed.cjs");');
  write(packageDir+"public/chunks/closed.cjs",'module.exports = "font data";');
  write(packageDir+"dynamic.cjs",'module.exports = require("./" + process.argv[2]);');
  write(packageDir+"outside.json",'{"not":"traced"}');
  const server = path.join(dir,".output/server");
  write(".output/server/"+packageDir+"package.json",JSON.stringify(metadata));
  return {write,server,packageDir};
};

test("traced local package subpaths supplement only literal assets and closed public CJS support files",()=>{
  const scratch=fs.mkdtempSync(path.join(fs.realpathSync(tmpdir()),"package-imports-"));
  try {
    const {server, packageDir, write}=setup(scratch);
    const plans=helpers.packageImportAssets(scratch,[]);
    assert.deepEqual(plans.map((p:{paths:string[]})=>p.paths),[["fonts/Font.json","public/Font.cjs","public/chunks/closed.cjs"]]);
    assert.deepEqual(helpers.packageImportAssets(scratch,["test-local-package"]),[]);
    helpers.copyPackageImportAssets(server,plans);
    assert.equal(fs.readFileSync(path.join(server,packageDir,"fonts/Font.json"),"utf8"),'{"text":"font"}');
    assert.equal(fs.existsSync(path.join(server,packageDir,"outside.json")),false);
    assert.equal(fs.existsSync(path.join(server,packageDir,"dynamic.cjs")),false);
    write(".output/server/"+packageDir+"fonts/Font.json","wrong bytes");
    assert.throws(()=>helpers.copyPackageImportAssets(server,plans),/different bytes/);
    fs.rmSync(path.join(server,packageDir,"fonts"),{recursive:true});
    fs.symlinkSync(scratch,path.join(server,packageDir,"fonts"));
    assert.throws(()=>helpers.copyPackageImportAssets(server,plans),/unsafe output directory/);
  } finally {fs.rmSync(scratch,{recursive:true,force:true});}
});

test("only one app-resolvable installed package scope qualifies for a conditional transitive asset map", () => {
  const scratch = fs.mkdtempSync(path.join(fs.realpathSync(tmpdir()), "package-imports-transitive-"));
  try {
    const { write, server, packageDir } = setup(scratch);
    write("package.json", '{"dependencies":{"test-parent":"1","test-other":"1"}}');
    for (const name of ["test-parent", "test-other"])
      write("node_modules/" + name + "/package.json", JSON.stringify({
        name, version: "1.0.0", dependencies: { "test-local-package": "1" },
      }));
    const meta = { name: "test-local-package", version: "1.0.0",
      imports: {
        "#cjs/*": { require: "./public/*.cjs", default: "./public/*.mjs" },
        "#reversed/*": { default: "./ignored/*.mjs", require: "./ignored/*.cjs" },
        "#arbitrary/*": { require: "./ignored/*.cjs", default: "./other/*.mjs" },
      },
      exports: { "./font": { require: "./public/Font.cjs", default: "./public/Font.mjs" },
        "./ignored": { require: "./ignored/NotFont.cjs", default: "./ignored/NotFont.mjs" } },
    };
    write(packageDir + "package.json", JSON.stringify(meta));
    write(packageDir + "public/Font.mjs", 'export default "normal tracing owns this branch";');
    write(packageDir + "ignored/NotFont.cjs", 'module.exports = "must not be copied";');
    write(".output/server/" + packageDir + "package.json", JSON.stringify(meta));
    const plans = helpers.packageImportAssets(scratch, []);
    assert.deepEqual(plans.map((p: { paths: string[] }) => p.paths), [["public/Font.cjs", "public/chunks/closed.cjs"]]);
    helpers.copyPackageImportAssets(server, plans);
    assert.equal(fs.existsSync(path.join(server, packageDir, "public/Font.cjs")), true);
    for (const file of ["public/Font.mjs", "ignored/NotFont.cjs"]) {
      assert.equal(fs.existsSync(path.join(server, packageDir, file)), false);
    }
    assert.deepEqual(helpers.packageImportAssets(scratch, ["test-local-package"]), []);
    write("node_modules/test-other/" + packageDir + "package.json", JSON.stringify({ ...meta, version: "2.0.0" }));
    assert.deepEqual(helpers.packageImportAssets(scratch, []), [], "name-based SSR externalization cannot collapse two versions");
    fs.rmSync(path.join(scratch, packageDir), { recursive: true });
    assert.deepEqual(helpers.packageImportAssets(scratch, []), [], "do not externalize a copy no longer resolvable from the app");
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});

test("paths through a symlinked temporary ancestor keep their physical package scope", () => {
  const scratch = fs.mkdtempSync(path.join(fs.realpathSync(tmpdir()), "package-imports-alias-"));
  try {
    const physical = path.join(scratch, "physical");
    const app = path.join(physical, "app");
    const alias = path.join(scratch, "aliased");
    const { packageDir } = setup(app);
    fs.symlinkSync(physical, alias, "dir");
    const logicalApp = path.join(alias, "app");
    const plans = helpers.packageImportAssets(logicalApp, []);
    assert.deepEqual(plans, helpers.packageImportAssets(app, []));
    assert.equal(plans.length, 1);
    assert.equal(plans[0].root, fs.realpathSync(path.join(app, packageDir)));
    helpers.copyPackageImportAssets(path.join(logicalApp, ".output/server"), plans);
    assert.equal(fs.readFileSync(path.join(app, ".output/server", packageDir, "fonts/Font.json"), "utf8"), '{"text":"font"}');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
