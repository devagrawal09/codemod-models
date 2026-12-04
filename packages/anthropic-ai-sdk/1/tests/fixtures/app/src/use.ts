import libDefault from "@anthropic-ai/sdk";
import * as lib from "@anthropic-ai/sdk";

export async function use(a: any, b: any, c: any) {
  const v0_0 = libDefault(a);
  v0_0.messages.create(a, b, c);
  const v1_0 = libDefault(a);
  v1_0.messages.stream(a, b, c);
  const v2_0 = libDefault(a);
  v2_0.messages.batches.create(a, b, c);
  const v3_0 = libDefault(a);
  v3_0.messages.countTokens(a, b, c);
  const v4_0 = libDefault(a);
  v4_0.beta.messages.create(a, b, c);
  const v5_0 = libDefault(a);
  v5_0.beta.messages.stream(a, b, c);
  const v6_0 = libDefault(a);
  v6_0.completions.create(a, b, c);
  const v7_0 = new lib.Anthropic(a);
  v7_0.messages.create(a, b, c);
  const v8_0 = new lib.Anthropic(a);
  v8_0.messages.stream(a, b, c);
  const v9_0 = new lib.Anthropic(a);
  v9_0.messages.batches.create(a, b, c);
  const v10_0 = new lib.Anthropic(a);
  v10_0.messages.countTokens(a, b, c);
  const v11_0 = new lib.Anthropic(a);
  v11_0.beta.messages.create(a, b, c);
  const v12_0 = new lib.Anthropic(a);
  v12_0.beta.messages.stream(a, b, c);
  const v13_0 = new lib.Anthropic(a);
  v13_0.completions.create(a, b, c);
}
