import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "openai",
    ecosystem: "npm",
    modules: [
      "openai"
    ],
    modeledFor: "7.x"
  },
  types: {
    "default()": [
      "OpenAI"
    ],
    "OpenAI()": [
      "OpenAI"
    ]
  },
  actions: [
    {
      api: "default().responses.create",
      kind: "outbound-request"
    },
    {
      api: "default().responses.stream",
      kind: "outbound-request"
    },
    {
      api: "default().chat.completions.create",
      kind: "outbound-request"
    },
    {
      api: "default().chat.completions.stream",
      kind: "outbound-request"
    },
    {
      api: "default().completions.create",
      kind: "outbound-request"
    },
    {
      api: "default().embeddings.create",
      kind: "outbound-request"
    },
    {
      api: "default().images.generate",
      kind: "outbound-request"
    },
    {
      api: "default().images.edit",
      kind: "outbound-request"
    },
    {
      api: "default().audio.speech.create",
      kind: "outbound-request"
    },
    {
      api: "default().audio.transcriptions.create",
      kind: "outbound-request"
    },
    {
      api: "default().files.create",
      kind: "outbound-request"
    },
    {
      api: "default().fine_tuning.jobs.create",
      kind: "outbound-request"
    },
    {
      api: "default().moderations.create",
      kind: "outbound-request"
    },
    {
      api: "default().files.delete",
      kind: "fs-delete"
    },
    {
      api: "default().files.del",
      kind: "fs-delete"
    },
    {
      api: "OpenAI().responses.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().responses.stream",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().chat.completions.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().chat.completions.stream",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().completions.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().embeddings.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().images.generate",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().images.edit",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().audio.speech.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().audio.transcriptions.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().files.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().fine_tuning.jobs.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().moderations.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().files.delete",
      kind: "fs-delete"
    },
    {
      api: "OpenAI().files.del",
      kind: "fs-delete"
    },
    {
      api: "AzureOpenAI().responses.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().responses.stream",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().chat.completions.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().chat.completions.stream",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().completions.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().embeddings.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().images.generate",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().images.edit",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().audio.speech.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().audio.transcriptions.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().files.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().fine_tuning.jobs.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().moderations.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().files.delete",
      kind: "fs-delete"
    },
    {
      api: "AzureOpenAI().files.del",
      kind: "fs-delete"
    }
  ],
  inert: [
    "default",
    "OpenAI",
    "AzureOpenAI",
    "toFile"
  ]
};

/**
 * openai. `new OpenAI().responses.create(...)`, `chat.completions.create(...)` and their relatives send a
 * request to the API, billed to the account whose key the client holds.
 */
export function openai() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default openai;
