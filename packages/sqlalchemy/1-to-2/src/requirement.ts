// The SQLAlchemy requirement in Python manifests, moved to 2.x. jssg has no
// TOML or requirements grammar, so these rewrite the requirement's text.
import { acceptsMajor } from "@codemod-models/sqlalchemy-1";

/** Manifests that can declare SQLAlchemy, as globs. */
export const MANIFESTS = ["**/pyproject.toml", "**/setup.py", "**/setup.cfg", "**/Pipfile", "**/requirements*.txt", "**/requirements/*.txt"];

/** Packages whose versions are tied to SQLAlchemy's major, and what 2.x needs. */
export const COMPANIONS: Record<string, string> = {
  "flask-sqlalchemy": "Flask-SQLAlchemy 3.0.4 or later supports SQLAlchemy 2",
  "sqlalchemy-utils": "SQLAlchemy-Utils 0.40 or later supports SQLAlchemy 2",
  "sqlalchemy2-stubs": "SQLAlchemy 2 ships its own types; remove sqlalchemy2-stubs",
  "sqlalchemy-stubs": "SQLAlchemy 2 ships its own types; remove sqlalchemy-stubs",
  alembic: "Alembic 1.9 or later supports SQLAlchemy 2",
  databases: "databases doesn't support SQLAlchemy 2 before 0.9",
  "sqlmodel": "SQLModel 0.0.14 or later supports SQLAlchemy 2",
  "geoalchemy2": "GeoAlchemy2 0.13 or later supports SQLAlchemy 2",
};

const ONLY_ONE = (range: string) => acceptsMajor(range, 1) && !acceptsMajor(range, 2);

/**
 * `text` with its SQLAlchemy requirement moved to `version` (`"2.0"`) when it
 * accepts only 1.x, and when it moved, a message for each companion package
 * the file declares.
 * Poetry tables get `^2.0`; PEP 621 lists, setup files and requirements get
 * `>=2.0,<3`. A requirement that already lets 2.x in is left as written.
 */
export function bumpRequirement(path: string, text: string, version = "2.0"): { text: string; left: string[] } {
  const name = path.split("/").at(-1)!;
  const major = version.split(".")[0]!;
  const pep = `>=${version},<${Number(major) + 1}`;
  const left: string[] = [];
  let out = text;
  if (name === "pyproject.toml" || name === "Pipfile") {
    // Poetry and Pipfile tables: sqlalchemy = "^1.4" or { version = "^1.4", extras = [...] }
    out = out.replace(/^(\s*["']?sqlalchemy["']?\s*=\s*)(?:"([^"]*)"|(\{[^}\n]*version\s*=\s*")([^"]*)("))/gim, (all, head, plain, open, inner, close) => {
      const range = plain ?? inner;
      if (!ONLY_ONE(range)) return all;
      const next = name === "Pipfile" ? pep : `^${version}`;
      return plain !== undefined ? `${head}"${next}"` : `${head}${open}${next}${close}`;
    });
  }
  // PEP 508 strings: "SQLAlchemy[asyncio]>=1.4,<2" in lists, setup.py, setup.cfg and requirements.
  out = out.replace(/(^|["'\s])(sqlalchemy(?:\[[^\]]*\])?)(\s*)((?:[<>=!~^]=?|===)\s*[\d.*]+(?:\s*,\s*(?:[<>=!~]=?|===)\s*[\d.*]+)*)/gim, (all, lead, pkg, space, range) => {
    return ONLY_ONE(range) ? `${lead}${pkg}${space}${pep}` : all;
  });
  if (out === text) return { text, left };
  for (const line of out.split("\n")) {
    const m = /^\s*["']?([A-Za-z0-9_.-]+)/.exec(line.replace(/^\s*-/, ""));
    const pkg = m?.[1]?.toLowerCase().replace(/_/g, "-");
    if (pkg && COMPANIONS[pkg] && !left.some((l) => l.includes(COMPANIONS[pkg]!))) left.push(`${path}: ${COMPANIONS[pkg]}; check the version declared here`);
  }
  return { text: out, left };
}
