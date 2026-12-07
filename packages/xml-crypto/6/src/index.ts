import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "xml-crypto",
    ecosystem: "npm",
    modules: [
      "xml-crypto"
    ],
    modeledFor: "6.x"
  },
  types: {
    "SignedXml()": [
      "SignedXml"
    ]
  },
  crypto: [
    {
      api: "SignedXml",
      operation: "other",
      function: "signature",
      protocol: "XML-DSig",
      algorithm: [
        {
          from: {
            arg: 0,
            option: "signatureAlgorithm"
          },
          names: {
            "http://www.w3.org/2000/09/xmldsig#rsa-sha1": {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-1",
              key_bits: null,
              function: "signature"
            },
            "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256": {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-256",
              key_bits: null,
              function: "signature"
            },
            "http://www.w3.org/2007/05/xmldsig-more#sha256-rsa-MGF1": {
              family: "RSA",
              algorithm: "RSASSA-PSS with SHA-256",
              key_bits: null,
              function: "signature"
            },
            "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512": {
              family: "RSA",
              algorithm: "RSASSA-PKCS1-v1_5 with SHA-512",
              key_bits: null,
              function: "signature"
            },
            "http://www.w3.org/2000/09/xmldsig#hmac-sha1": "symmetric"
          }
        }
      ],
      note: "no signatureAlgorithm option at `new SignedXml(...)`: xml-crypto 6 has no default (signed-xml.js:68 sets it undefined; findSignatureAlgorithm throws 'signatureAlgorithm is required', signed-xml.js:467-470), so it is set as a property (`sig.signatureAlgorithm = ...`) elsewhere"
    },
    {
      api: "SignedXml().computeSignature",
      operation: "sign",
      function: "signature",
      protocol: "XML-DSig",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      payload: 0,
      note: "no signatureAlgorithm option at `new SignedXml(...)`: xml-crypto 6 has no default (signed-xml.js:68 sets it undefined; findSignatureAlgorithm throws 'signatureAlgorithm is required', signed-xml.js:467-470), so it is set as a property (`sig.signatureAlgorithm = ...`) elsewhere"
    },
    {
      api: "SignedXml().computeSignatureAsync",
      operation: "sign",
      function: "signature",
      protocol: "XML-DSig",
      algorithm: [
        {
          fromMaker: true
        }
      ],
      payload: 0,
      note: "no signatureAlgorithm option at `new SignedXml(...)`: xml-crypto 6 has no default (signed-xml.js:68 sets it undefined; findSignatureAlgorithm throws 'signatureAlgorithm is required', signed-xml.js:467-470), so it is set as a property (`sig.signatureAlgorithm = ...`) elsewhere"
    },
    {
      api: "SignedXml().checkSignature",
      operation: "verify",
      function: "signature",
      protocol: "XML-DSig",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA (XML-DSig SignatureMethod of the document)",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "the document's SignatureMethod picks the algorithm (loadSignature, signed-xml.js:610-612) among the registered ones, which are RSA only by default (signed-xml.js:130-137: rsa-sha1, rsa-sha256, sha256-rsa-MGF1, rsa-sha512); after enableHMAC() only hmac-sha1 (signed-xml.js:169-174). The key size comes from the certificate"
    },
    {
      api: "SignedXml().checkSignatureAsync",
      operation: "verify",
      function: "signature",
      protocol: "XML-DSig",
      algorithm: [
        {
          fixed: {
            family: "RSA",
            algorithm: "RSA (XML-DSig SignatureMethod of the document)",
            key_bits: null,
            function: "signature"
          }
        }
      ],
      note: "the document's SignatureMethod picks the algorithm (loadSignature, signed-xml.js:610-612) among the registered ones, which are RSA only by default (signed-xml.js:130-137: rsa-sha1, rsa-sha256, sha256-rsa-MGF1, rsa-sha512); after enableHMAC() only hmac-sha1 (signed-xml.js:169-174). The key size comes from the certificate"
    },
    {
      api: "SignedXml().enableHMAC",
      operation: "other",
      scope: "symmetric",
      note: "switches the instance to hmac-sha1 only (signed-xml.js:169-174)"
    }
  ],
  inert: [
    "SignedXml().addReference",
    "SignedXml().loadSignature",
    "SignedXml().findSignatures",
    "SignedXml().getSignedXml",
    "SignedXml().getSignatureXml",
    "SignedXml().getOriginalXmlWithIds",
    "SignedXml().validateElementAgainstReferences",
    "SignedXml.getKeyInfoContent",
    "SignedXml.getCertFromKeyInfo",
    "C14nCanonicalization",
    "C14nCanonicalizationWithComments",
    "ExclusiveCanonicalization",
    "ExclusiveCanonicalizationWithComments",
    "findAncestorNs",
    "normalizePem",
    "pemCertificates",
    "pemToDer",
    "toPem",
    "derToPem",
    "createOptionalCallbackFunction",
    "isArrayHasLength",
    "findAttr",
    "findChildren",
    "findChilds",
    "isDescendantOf",
    "encodeSpecialCharactersInAttribute",
    "encodeSpecialCharactersInText",
    "validateDigestValue"
  ]
};

/**
 * xml-crypto. `new SignedXml({ privateKey, signatureAlgorithm })` then `computeSignature(xml)` signs with the algorithm
 * URI given (6.x has no default); `checkSignature(xml)` verifies with the document's SignatureMethod, RSA unless
 * `enableHMAC()` switched the instance to hmac-sha1.
 */
export function xmlCrypto() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default xmlCrypto;
