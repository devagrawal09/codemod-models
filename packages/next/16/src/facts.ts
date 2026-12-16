/** A source fact the model cannot establish; not evidence that it is absent. */
export interface UnknownFact {
  kind: "unknown";
  file: string;
  line: number;
  why: string;
}

export function unknownFact(file: string, line: number, why: string): UnknownFact {
  return { kind: "unknown", file, line, why };
}
