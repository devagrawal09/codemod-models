import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "openai",
    ecosystem: "npm",
    modules: [
      "openai"
    ],
    modeledFor: "6.x"
  },
  types: {
    "default()": [
      "OpenAI"
    ],
    "OpenAI()": [
      "OpenAI"
    ],
    "AzureOpenAI()": [
      "AzureOpenAI"
    ],
    "BedrockOpenAI()": [
      "BedrockOpenAI"
    ]
  },
  actions: [
    {
      api: "default().responses.create",
      kind: "outbound-request"
    },
    {
      api: "default().responses.parse",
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
      api: "default().chat.completions.parse",
      kind: "outbound-request"
    },
    {
      api: "default().chat.completions.stream",
      kind: "outbound-request"
    },
    {
      api: "default().chat.completions.runTools",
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
      api: "default().images.createVariation",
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
      api: "default().audio.translations.create",
      kind: "outbound-request"
    },
    {
      api: "default().files.create",
      kind: "outbound-request"
    },
    {
      api: "default().uploads.create",
      kind: "outbound-request"
    },
    {
      api: "default().batches.create",
      kind: "outbound-request"
    },
    {
      api: "default().videos.create",
      kind: "outbound-request"
    },
    {
      api: "default().fineTuning.jobs.create",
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
      api: "OpenAI().responses.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().responses.parse",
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
      api: "OpenAI().chat.completions.parse",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().chat.completions.stream",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().chat.completions.runTools",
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
      api: "OpenAI().images.createVariation",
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
      api: "OpenAI().audio.translations.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().files.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().uploads.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().batches.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().videos.create",
      kind: "outbound-request"
    },
    {
      api: "OpenAI().fineTuning.jobs.create",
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
      api: "AzureOpenAI().responses.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().responses.parse",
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
      api: "AzureOpenAI().chat.completions.parse",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().chat.completions.stream",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().chat.completions.runTools",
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
      api: "AzureOpenAI().images.createVariation",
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
      api: "AzureOpenAI().audio.translations.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().files.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().uploads.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().batches.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().videos.create",
      kind: "outbound-request"
    },
    {
      api: "AzureOpenAI().fineTuning.jobs.create",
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
      api: "BedrockOpenAI().responses.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().responses.parse",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().responses.stream",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().chat.completions.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().chat.completions.parse",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().chat.completions.stream",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().chat.completions.runTools",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().completions.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().embeddings.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().images.generate",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().images.edit",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().images.createVariation",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().audio.speech.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().audio.transcriptions.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().audio.translations.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().files.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().uploads.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().batches.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().videos.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().fineTuning.jobs.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().moderations.create",
      kind: "outbound-request"
    },
    {
      api: "BedrockOpenAI().files.delete",
      kind: "fs-delete"
    }
  ],
  guards: [
    {
      api: "default().webhooks.unwrap",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    },
    {
      api: "default().webhooks.verifySignature",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    },
    {
      api: "OpenAI().webhooks.unwrap",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    },
    {
      api: "OpenAI().webhooks.verifySignature",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    },
    {
      api: "AzureOpenAI().webhooks.unwrap",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    },
    {
      api: "AzureOpenAI().webhooks.verifySignature",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    },
    {
      api: "BedrockOpenAI().webhooks.unwrap",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    },
    {
      api: "BedrockOpenAI().webhooks.verifySignature",
      as: "check",
      proves: "authentication",
      note: "the promise rejects when the webhook signature does not match"
    }
  ],
  inert: [
    "default",
    "OpenAI",
    "AzureOpenAI",
    "BedrockOpenAI",
    "toFile"
  ]
};

/**
 * openai 6. `new OpenAI().responses.create(...)`, `chat.completions.create(...)` and their relatives send a
 * request to the API, billed to the account whose key the client holds.
 */
export function openai() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default openai;
