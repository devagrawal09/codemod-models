import { declarationFor } from "@codemod-models/sqlalchemy-1";

/** Whether the nearest manifest declaring SQLAlchemy above `file` is on 1.x (a lockfile next to it first). */
export function declaresSqlAlchemy1(file: string): boolean {
  const declaration = declarationFor(file);
  return declaration?.version?.split(".")[0] === "1";
}
