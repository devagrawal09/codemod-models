import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "axios",
    ecosystem: "npm",
    modules: [
      "axios"
    ],
    modeledFor: "1.x"
  },
  types: {
    "create()": [
      "AxiosInstance"
    ]
  },
  sinks: [
    {
      api: "default",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "url"
        },
        {
          arg: 0,
          option: "baseURL"
        },
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "get",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "delete",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "head",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "options",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "post",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "put",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "patch",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "postForm",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "putForm",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "patchForm",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "query",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "request",
      kind: "url",
      args: [
        {
          arg: 0,
          option: "url"
        },
        {
          arg: 0,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create()()",
      kind: "url",
      args: [
        0,
        {
          arg: 0,
          option: "url"
        }
      ]
    },
    {
      api: "create().get",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().delete",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().head",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().options",
      kind: "url",
      args: [
        0,
        {
          arg: 1,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().post",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().put",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().patch",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().postForm",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().putForm",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().patchForm",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().query",
      kind: "url",
      args: [
        0,
        {
          arg: 2,
          option: "baseURL"
        }
      ]
    },
    {
      api: "create().request",
      kind: "url",
      args: [
        {
          arg: 0,
          option: "url"
        },
        {
          arg: 0,
          option: "baseURL"
        }
      ]
    }
  ],
  propagators: [
    {
      api: "getUri"
    },
    {
      api: "create().getUri"
    }
  ],
  actions: [
    {
      api: "default",
      kind: "outbound-request"
    },
    {
      api: "create()()",
      kind: "outbound-request"
    },
    {
      api: "get",
      kind: "outbound-request"
    },
    {
      api: "delete",
      kind: "outbound-request"
    },
    {
      api: "head",
      kind: "outbound-request"
    },
    {
      api: "options",
      kind: "outbound-request"
    },
    {
      api: "post",
      kind: "outbound-request"
    },
    {
      api: "put",
      kind: "outbound-request"
    },
    {
      api: "patch",
      kind: "outbound-request"
    },
    {
      api: "postForm",
      kind: "outbound-request"
    },
    {
      api: "putForm",
      kind: "outbound-request"
    },
    {
      api: "patchForm",
      kind: "outbound-request"
    },
    {
      api: "query",
      kind: "outbound-request"
    },
    {
      api: "request",
      kind: "outbound-request"
    },
    {
      api: "create().get",
      kind: "outbound-request"
    },
    {
      api: "create().delete",
      kind: "outbound-request"
    },
    {
      api: "create().head",
      kind: "outbound-request"
    },
    {
      api: "create().options",
      kind: "outbound-request"
    },
    {
      api: "create().post",
      kind: "outbound-request"
    },
    {
      api: "create().put",
      kind: "outbound-request"
    },
    {
      api: "create().patch",
      kind: "outbound-request"
    },
    {
      api: "create().postForm",
      kind: "outbound-request"
    },
    {
      api: "create().putForm",
      kind: "outbound-request"
    },
    {
      api: "create().patchForm",
      kind: "outbound-request"
    },
    {
      api: "create().query",
      kind: "outbound-request"
    },
    {
      api: "create().request",
      kind: "outbound-request"
    }
  ],
  inert: [
    "create",
    "isAxiosError",
    "isCancel",
    "all",
    "spread"
  ]
};

/**
 * axios. `axios(config)`, `axios(url, config)`, `axios.get(url)` and the other helpers send a request to `url`.
 * An absolute `url` wins over `baseURL` (unless `allowAbsoluteUrls: false`), so an instance from
 * `axios.create({ baseURL })` is not bound to that host; axios's own docs say `baseURL` is not a security boundary.
 */
export function axios() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default axios;
