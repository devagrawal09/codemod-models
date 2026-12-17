// Flight rows in the pinned React RSC decoder: hex id, colon, optional tag,
// then a newline-terminated payload or a hex byte length and comma. Binary
// and large-text payloads can contain a newline followed by something that
// looks like an error row. Skip them by length, not with a regex on chunks.
const tagBytes = (tags: string) => new Set(Array.from(tags, (tag) => tag.charCodeAt(0)));
const lengthTags = tagBytes("TAOobUSsLlGgMmV");
const lineTags = tagBytes("IHENDJWRrXxC#");
const globalTags = tagBytes("HNW");
const modelStarts = tagBytes('"{[-0123456789');
const literals = new Map([[102, "false"], [110, "null"], [116, "true"]]);
let warned = false;

function hex(byte: number): number {
  if (byte >= 48 && byte <= 57) return byte - 48;
  if (byte >= 97 && byte <= 102) return byte - 87;
  return -1;
}

class FlightFramingError extends Error {}

/** Check an unbounded replay for errors not reachable in the decoded tree. If
 * the wire format is unfamiliar, leave the decoded tree's verdict alone. */
export async function checkFlightRows(stream: ReadableStream<Uint8Array>): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let state: "id" | "tag" | "length" | "binary" | "line" = "id";
  let hasId = false;
  let hasLength = false;
  let bytes = 0;
  let errorRow = false;
  let errorText = "";
  let literal: string | undefined;
  let failure: Error | undefined;
  try {
    for (;;) {
      const { done, value: chunk } = await reader.read();
      if (done) {
        if (state !== "id" || hasId) throw new FlightFramingError();
        break;
      }
      let i = 0;
      while (i < chunk.length) {
        if (state === "id") {
          const byte = chunk[i++] ?? -1;
          if (byte === 58) state = "tag";
          else if (hex(byte) >= 0) hasId = true;
          else throw new FlightFramingError();
        } else if (state === "tag") {
          const tag = chunk[i] ?? -1;
          if (!hasId && !globalTags.has(tag)) throw new FlightFramingError();
          hasId = false;
          errorRow = tag === 69; // E
          if (lengthTags.has(tag)) {
            i++;
            hasLength = false;
            state = "length";
          } else {
            literal = literals.get(tag);
            if (lineTags.has(tag)) i++;
            else if (!modelStarts.has(tag) && literal === undefined) throw new FlightFramingError();
            state = "line";
          }
        } else if (state === "length") {
          const byte = chunk[i++] ?? -1;
          if (byte === 44 && hasLength) state = bytes === 0 ? "id" : "binary";
          else {
            const digit = hex(byte);
            if (digit < 0) throw new FlightFramingError();
            hasLength = true;
            bytes = bytes * 16 + digit;
            if (!Number.isSafeInteger(bytes)) throw new FlightFramingError();
          }
        } else if (state === "binary") {
          const consumed = Math.min(bytes, chunk.length - i);
          i += consumed;
          bytes -= consumed;
          if (bytes === 0) state = "id";
        } else {
          const end = chunk.indexOf(10, i);
          if (literal !== undefined) {
            const fragment = chunk.subarray(i, end < 0 ? undefined : end);
            for (const byte of fragment) {
              if (byte !== literal.charCodeAt(0)) throw new FlightFramingError();
              literal = literal.slice(1);
            }
            if (end >= 0 && literal.length) throw new FlightFramingError();
          }
          if (errorRow) {
            try {
              errorText += decoder.decode(chunk.subarray(i, end < 0 ? undefined : end), { stream: end < 0 });
              if (end >= 0) {
                const payload: unknown = JSON.parse(errorText);
                if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new FlightFramingError();
                const digest = "digest" in payload ? payload.digest : undefined;
                if (digest !== undefined && typeof digest !== "string") throw new FlightFramingError();
                failure ??= Object.assign(new Error("The server component stream failed"), { digest });
                errorText = "";
              }
            } catch {
              throw new FlightFramingError();
            }
          }
          if (end < 0) break;
          i = end + 1;
          state = "id";
        }
      }
    }
  } catch (error) {
    if (!(error instanceof FlightFramingError)) throw error; // A replay I/O failure is real.
    if (!warned) {
      warned = true;
      console.warn("[next-to-start] Unsupported Flight rows; using the decoded tree only.");
    }
    return;
  } finally {
    reader.releaseLock();
  }
  if (failure) throw failure;
}
