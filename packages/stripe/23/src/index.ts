import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "stripe",
    ecosystem: "npm",
    modules: [
      "stripe"
    ],
    modeledFor: "23.x"
  },
  types: {
    "default()": [
      "Stripe"
    ],
    "Stripe()": [
      "Stripe"
    ]
  },
  actions: [
    {
      api: "default().*.create",
      kind: "payment"
    },
    {
      api: "default().*.*.create",
      kind: "payment"
    },
    {
      api: "default().*.update",
      kind: "payment"
    },
    {
      api: "default().*.*.update",
      kind: "payment"
    },
    {
      api: "default().*.del",
      kind: "payment"
    },
    {
      api: "default().*.*.del",
      kind: "payment"
    },
    {
      api: "default().*.cancel",
      kind: "payment"
    },
    {
      api: "default().*.*.cancel",
      kind: "payment"
    },
    {
      api: "default().*.capture",
      kind: "payment"
    },
    {
      api: "default().*.*.capture",
      kind: "payment"
    },
    {
      api: "default().*.confirm",
      kind: "payment"
    },
    {
      api: "default().*.*.confirm",
      kind: "payment"
    },
    {
      api: "default().*.pay",
      kind: "payment"
    },
    {
      api: "default().*.*.pay",
      kind: "payment"
    },
    {
      api: "default().*.refund",
      kind: "payment"
    },
    {
      api: "default().*.*.refund",
      kind: "payment"
    },
    {
      api: "default().*.voidInvoice",
      kind: "payment"
    },
    {
      api: "default().*.*.voidInvoice",
      kind: "payment"
    },
    {
      api: "default().*.finalizeInvoice",
      kind: "payment"
    },
    {
      api: "default().*.*.finalizeInvoice",
      kind: "payment"
    },
    {
      api: "default().*.sendInvoice",
      kind: "payment"
    },
    {
      api: "default().*.*.sendInvoice",
      kind: "payment"
    },
    {
      api: "default().*.expire",
      kind: "payment"
    },
    {
      api: "default().*.*.expire",
      kind: "payment"
    },
    {
      api: "Stripe().*.create",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.create",
      kind: "payment"
    },
    {
      api: "Stripe().*.update",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.update",
      kind: "payment"
    },
    {
      api: "Stripe().*.del",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.del",
      kind: "payment"
    },
    {
      api: "Stripe().*.cancel",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.cancel",
      kind: "payment"
    },
    {
      api: "Stripe().*.capture",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.capture",
      kind: "payment"
    },
    {
      api: "Stripe().*.confirm",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.confirm",
      kind: "payment"
    },
    {
      api: "Stripe().*.pay",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.pay",
      kind: "payment"
    },
    {
      api: "Stripe().*.refund",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.refund",
      kind: "payment"
    },
    {
      api: "Stripe().*.voidInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.voidInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.finalizeInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.finalizeInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.sendInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.sendInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.expire",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.expire",
      kind: "payment"
    }
  ],
  guards: [
    {
      api: "default().webhooks.constructEvent",
      as: "check",
      proves: "authentication",
      note: "verifies the webhook signature"
    },
    {
      api: "default().webhooks.constructEventAsync",
      as: "check",
      proves: "authentication",
      note: "verifies the webhook signature"
    },
    {
      api: "Stripe().webhooks.constructEvent",
      as: "check",
      proves: "authentication",
      note: "verifies the webhook signature"
    },
    {
      api: "Stripe().webhooks.constructEventAsync",
      as: "check",
      proves: "authentication",
      note: "verifies the webhook signature"
    }
  ],
  inert: [
    "default",
    "Stripe"
  ]
};

/**
 * stripe. `new Stripe(key).<resource>.create(...)` and its relatives act on the Stripe account: charges,
 * payment intents, refunds, subscriptions, customers, checkout sessions, transfers and payouts.
 * `webhooks.constructEvent(body, signature, secret)` throws unless the signature matches.
 */
export function stripe() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default stripe;
