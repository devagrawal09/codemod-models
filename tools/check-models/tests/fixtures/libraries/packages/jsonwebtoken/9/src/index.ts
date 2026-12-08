import { cryptoModule } from "@codemod-models/node-24";
import { glob } from "@codemod-models/glob-15";
import { app } from "@codemod-models/express-5";
import { createHmac } from "node:crypto";

/** Names that hold library words: never matched. */
export const nameNode = 1;
export class Validator {}
export const wsUrl = "ws";
/** A library module in a string: flagged. */
export const emailCheck = () => "validator/lib/isEmail";
/** A framework name in the API: flagged. */
export const vueCompat = () => [cryptoModule, glob, app, createHmac];
