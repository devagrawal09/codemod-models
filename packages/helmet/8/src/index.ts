import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "helmet",
    ecosystem: "npm",
    modules: [
      "helmet"
    ],
    modeledFor: "8.x"
  },
  switches: [
    {
      api: "default",
      arg: {
        arg: 0,
        option: "contentSecurityPolicy"
      },
      concern: "headers",
      unsafe: [
        false
      ]
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: "strictTransportSecurity"
      },
      concern: "headers",
      unsafe: [
        false
      ]
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: "hsts"
      },
      concern: "headers",
      unsafe: [
        false
      ]
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: "xFrameOptions"
      },
      concern: "headers",
      unsafe: [
        false
      ]
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: "frameguard"
      },
      concern: "headers",
      unsafe: [
        false
      ]
    }
  ],
  inert: [
    "default",
    "contentSecurityPolicy",
    "crossOriginEmbedderPolicy",
    "crossOriginOpenerPolicy",
    "crossOriginResourcePolicy",
    "originAgentCluster",
    "referrerPolicy",
    "strictTransportSecurity",
    "hsts",
    "xContentTypeOptions",
    "noSniff",
    "xDnsPrefetchControl",
    "dnsPrefetchControl",
    "xDownloadOptions",
    "ieNoOpen",
    "xFrameOptions",
    "frameguard",
    "xPermittedCrossDomainPolicies",
    "permittedCrossDomainPolicies",
    "xPoweredBy",
    "hidePoweredBy",
    "xXssProtection",
    "xssFilter"
  ]
};

/**
 * helmet. `helmet(options)` returns middleware that sets security headers; each header has its own export too.
 * Its defaults are safe; an option set to `false` turns a header off.
 */
export function helmet() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default helmet;
