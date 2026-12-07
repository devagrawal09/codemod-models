import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "stripe",
    ecosystem: "npm",
    modules: [
      "stripe"
    ],
    modeledFor: "22.x"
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
      api: "default().*.*.*.create",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.create",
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
      api: "default().*.*.*.update",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.update",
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
      api: "default().*.*.*.del",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.del",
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
      api: "default().*.*.*.cancel",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.cancel",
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
      api: "default().*.*.*.capture",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.capture",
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
      api: "default().*.*.*.confirm",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.confirm",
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
      api: "default().*.*.*.pay",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.pay",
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
      api: "default().*.*.*.refund",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.refund",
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
      api: "default().*.*.*.voidInvoice",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.voidInvoice",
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
      api: "default().*.*.*.finalizeInvoice",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.finalizeInvoice",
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
      api: "default().*.*.*.sendInvoice",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.sendInvoice",
      kind: "payment"
    },
    {
      api: "default().*.markUncollectible",
      kind: "payment"
    },
    {
      api: "default().*.*.markUncollectible",
      kind: "payment"
    },
    {
      api: "default().*.*.*.markUncollectible",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.markUncollectible",
      kind: "payment"
    },
    {
      api: "default().*.incrementAuthorization",
      kind: "payment"
    },
    {
      api: "default().*.*.incrementAuthorization",
      kind: "payment"
    },
    {
      api: "default().*.*.*.incrementAuthorization",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.incrementAuthorization",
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
      api: "default().*.*.*.expire",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.expire",
      kind: "payment"
    },
    {
      api: "default().*.reverse",
      kind: "payment"
    },
    {
      api: "default().*.*.reverse",
      kind: "payment"
    },
    {
      api: "default().*.*.*.reverse",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.reverse",
      kind: "payment"
    },
    {
      api: "default().*.close",
      kind: "payment"
    },
    {
      api: "default().*.*.close",
      kind: "payment"
    },
    {
      api: "default().*.*.*.close",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.close",
      kind: "payment"
    },
    {
      api: "default().*.attach",
      kind: "payment"
    },
    {
      api: "default().*.*.attach",
      kind: "payment"
    },
    {
      api: "default().*.*.*.attach",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.attach",
      kind: "payment"
    },
    {
      api: "default().*.detach",
      kind: "payment"
    },
    {
      api: "default().*.*.detach",
      kind: "payment"
    },
    {
      api: "default().*.*.*.detach",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.detach",
      kind: "payment"
    },
    {
      api: "default().*.approve",
      kind: "payment"
    },
    {
      api: "default().*.*.approve",
      kind: "payment"
    },
    {
      api: "default().*.*.*.approve",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.approve",
      kind: "payment"
    },
    {
      api: "default().*.decline",
      kind: "payment"
    },
    {
      api: "default().*.*.decline",
      kind: "payment"
    },
    {
      api: "default().*.*.*.decline",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.decline",
      kind: "payment"
    },
    {
      api: "default().*.reject",
      kind: "payment"
    },
    {
      api: "default().*.*.reject",
      kind: "payment"
    },
    {
      api: "default().*.*.*.reject",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.reject",
      kind: "payment"
    },
    {
      api: "default().*.resume",
      kind: "payment"
    },
    {
      api: "default().*.*.resume",
      kind: "payment"
    },
    {
      api: "default().*.*.*.resume",
      kind: "payment"
    },
    {
      api: "default().*.*.*.*.resume",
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
      api: "Stripe().*.*.*.create",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.create",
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
      api: "Stripe().*.*.*.update",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.update",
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
      api: "Stripe().*.*.*.del",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.del",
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
      api: "Stripe().*.*.*.cancel",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.cancel",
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
      api: "Stripe().*.*.*.capture",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.capture",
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
      api: "Stripe().*.*.*.confirm",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.confirm",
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
      api: "Stripe().*.*.*.pay",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.pay",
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
      api: "Stripe().*.*.*.refund",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.refund",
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
      api: "Stripe().*.*.*.voidInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.voidInvoice",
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
      api: "Stripe().*.*.*.finalizeInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.finalizeInvoice",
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
      api: "Stripe().*.*.*.sendInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.sendInvoice",
      kind: "payment"
    },
    {
      api: "Stripe().*.markUncollectible",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.markUncollectible",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.markUncollectible",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.markUncollectible",
      kind: "payment"
    },
    {
      api: "Stripe().*.incrementAuthorization",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.incrementAuthorization",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.incrementAuthorization",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.incrementAuthorization",
      kind: "payment"
    },
    {
      api: "Stripe().*.expire",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.expire",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.expire",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.expire",
      kind: "payment"
    },
    {
      api: "Stripe().*.reverse",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.reverse",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.reverse",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.reverse",
      kind: "payment"
    },
    {
      api: "Stripe().*.close",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.close",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.close",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.close",
      kind: "payment"
    },
    {
      api: "Stripe().*.attach",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.attach",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.attach",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.attach",
      kind: "payment"
    },
    {
      api: "Stripe().*.detach",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.detach",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.detach",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.detach",
      kind: "payment"
    },
    {
      api: "Stripe().*.approve",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.approve",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.approve",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.approve",
      kind: "payment"
    },
    {
      api: "Stripe().*.decline",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.decline",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.decline",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.decline",
      kind: "payment"
    },
    {
      api: "Stripe().*.reject",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.reject",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.reject",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.reject",
      kind: "payment"
    },
    {
      api: "Stripe().*.resume",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.resume",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.resume",
      kind: "payment"
    },
    {
      api: "Stripe().*.*.*.*.resume",
      kind: "payment"
    }
  ],
  guards: [
    {
      api: "default().webhooks.constructEvent",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "default().webhooks.constructEventAsync",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "default().webhooks.signature.verifyHeader",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "default().webhooks.signature.verifyHeaderAsync",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "Stripe().webhooks.constructEvent",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "Stripe().webhooks.constructEventAsync",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "Stripe().webhooks.signature.verifyHeader",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "Stripe().webhooks.signature.verifyHeaderAsync",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "Stripe.webhooks.constructEvent",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "Stripe.webhooks.constructEventAsync",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "Stripe.webhooks.signature.verifyHeader",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "Stripe.webhooks.signature.verifyHeaderAsync",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "webhooks.constructEvent",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "webhooks.constructEventAsync",
      as: "check",
      proves: "authentication",
      note: "throws (or rejects) when the webhook signature does not match"
    },
    {
      api: "webhooks.signature.verifyHeader",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "webhooks.signature.verifyHeaderAsync",
      as: "check",
      proves: "authentication",
      note: "throws when the signature does not match; without a `tolerance` argument it does not check the timestamp (stripe 22 passes `tolerance || 0`)"
    },
    {
      api: "default().parseEventNotification",
      as: "check",
      proves: "authentication",
      note: "verifies the signature before parsing a v2 event notification"
    },
    {
      api: "default().parseEventNotificationAsync",
      as: "check",
      proves: "authentication",
      note: "verifies the signature before parsing a v2 event notification"
    },
    {
      api: "Stripe().parseEventNotification",
      as: "check",
      proves: "authentication",
      note: "verifies the signature before parsing a v2 event notification"
    },
    {
      api: "Stripe().parseEventNotificationAsync",
      as: "check",
      proves: "authentication",
      note: "verifies the signature before parsing a v2 event notification"
    }
  ],
  inert: [
    "default",
    "Stripe",
    "default().webhooks.constructEventWithoutVerification",
    "default().parseEventNotificationWithoutVerification",
    "default().webhooks.generateTestHeaderString",
    "default().constructEventWithoutVerification",
    "Stripe().webhooks.constructEventWithoutVerification",
    "Stripe().parseEventNotificationWithoutVerification",
    "Stripe().webhooks.generateTestHeaderString",
    "Stripe().constructEventWithoutVerification"
  ]
};

/**
 * stripe 22. `new Stripe(key).<resource>.create(...)` and its relatives act on the Stripe account: charges,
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
