import { bcrypt } from "@codemod-models/bcrypt-5";
import { cryptography } from "@codemod-models/cryptography-51";
import { googleAuth } from "@codemod-models/google-auth-2";
import { itsdangerous } from "@codemod-models/itsdangerous-2";
import { paramiko } from "@codemod-models/paramiko-5";
import { pycryptodome } from "@codemod-models/pycryptodome-4";
import { pyjwt } from "@codemod-models/pyjwt-2";
import { pynacl } from "@codemod-models/pynacl-1";
import { pyopenssl } from "@codemod-models/pyopenssl-26";
import { pythonJose } from "@codemod-models/python-jose-3";

/**
 * The PyPI `crypto` tier-1 models (docs/security-models/LIBRARIES.md), in score order, for the
 * Python pass the 2.1 port adds. Factories, not facts: call them inside a step, as the npm and
 * crate lists in workflow.ts are, e.g. `pyModels.flatMap((model) => model().security())`.
 * workflow.ts does not read Python files yet; until it does, .py files stay "not covered".
 */
export const pyModels = [cryptography, pyjwt, googleAuth, pycryptodome, paramiko, bcrypt, pynacl, pyopenssl, itsdangerous, pythonJose] as const;
