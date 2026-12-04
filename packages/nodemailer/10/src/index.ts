import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "nodemailer",
    ecosystem: "npm",
    modules: [
      "nodemailer"
    ],
    modeledFor: "10.x"
  },
  types: {
    "createTransport()": [
      "Transporter"
    ]
  },
  actions: [
    {
      api: "createTransport().sendMail",
      kind: "email"
    },
    {
      api: "default.createTransport().sendMail",
      kind: "email"
    }
  ],
  switches: [
    {
      api: "createTransport",
      arg: {
        arg: 0,
        option: [
          "tls",
          "rejectUnauthorized"
        ]
      },
      concern: "tls-verify",
      unsafe: [
        false
      ]
    }
  ],
  inert: [
    "createTransport",
    "createTestAccount",
    "getTestMessageUrl",
    "createTransport().verify"
  ]
};

/**
 * Nodemailer. `createTransport(options).sendMail(message)` sends an email.
 * `tls: { rejectUnauthorized: false }` in the transport options turns certificate verification off.
 */
export function nodemailer() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nodemailer;
