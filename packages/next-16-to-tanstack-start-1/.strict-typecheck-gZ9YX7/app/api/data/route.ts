import { readFileSync } from "node:fs";
import { join } from "node:path";
export function GET() {
  return new Response(readFileSync(join(process.cwd(), "content", "a.txt"), "utf8"));
}
