// One JSON record per completed test, including nested tests and assertion failures.
import { inspect } from "node:util";

export default async function* report(events) {
  for await (const { type, data } of events) {
    if (type === "test:complete") {
      const { file, name, nesting, entryFile, line, column, skip, todo, details } = data;
      yield `${JSON.stringify({
        file, name, nesting, entryFile, line, column, skip, todo,
        passed: details.passed, ms: details.duration_ms, parent: details.classname,
        error: details.error && inspect(details.error, { colors: false, depth: 5 }),
      })}\n`;
    } else if (type === "test:summary" && !data.file) {
      yield `${JSON.stringify({ summary: data.counts })}\n`;
    }
  }
}
