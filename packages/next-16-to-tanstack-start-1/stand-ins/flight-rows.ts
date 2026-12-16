// Flight rows in the pinned React RSC decoder: hex id, colon, optional tag,
// then a newline-terminated payload or a hex byte length and comma. Binary
// and large-text payloads can contain a newline followed by something that
// looks like an error row. Skip them by length, not with a regex on chunks.
const lengthTags = new Set(Array.from("TAOobUSsLlGgMmV", (tag) => tag.charCodeAt(0)));

/** Check an unbounded replay for errors not reachable in the decoded tree. */
export async function checkFlightRows(stream: ReadableStream<Uint8Array>): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let state: "id" | "tag" | "length" | "binary" | "line" = "id";
  let bytes = 0;
  let errorRow = false;
  let errorText = "";
  try {
    for (;;) {
      const { done, value: chunk } = await reader.read();
      if (done) return;
      let i = 0;
      while (i < chunk.length) {
        if (state === "id") {
          const colon = chunk.indexOf(58, i);
          if (colon < 0) break;
          i = colon + 1;
          state = "tag";
        } else if (state === "tag") {
          const tag = chunk[i] ?? 0;
          errorRow = tag === 69; // E
          if (lengthTags.has(tag)) {
            i++;
            state = "length";
          } else {
            if (errorRow) i++;
            state = "line";
          }
        } else if (state === "length") {
          const digit = chunk[i++] ?? 0;
          if (digit === 44) state = bytes === 0 ? "id" : "binary";
          else bytes = bytes * 16 + (digit >= 97 ? digit - 87 : digit - 48);
        } else if (state === "binary") {
          const consumed = Math.min(bytes, chunk.length - i);
          i += consumed;
          bytes -= consumed;
          if (bytes === 0) state = "id";
        } else {
          const end = chunk.indexOf(10, i);
          if (errorRow) {
            errorText += decoder.decode(chunk.subarray(i, end < 0 ? undefined : end), { stream: end < 0 });
            if (end >= 0) {
              const { digest } = JSON.parse(errorText) as { digest?: unknown };
              throw Object.assign(new Error("The server component stream failed"), { digest });
            }
          }
          if (end < 0) break;
          i = end + 1;
          state = "id";
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
