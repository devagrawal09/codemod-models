import { check } from "./auth.js";
import { compactVerify } from "jose";

check(input, opaqueKey, { algorithms: ["HS256"] }); // symmetric clone
check(input, opaqueKey, { algorithms: ["RS256"] }); // public clone
check(input, opaqueKey); // unknown clone
compactVerify(input, opaqueKey, { algorithms: ["RS256"] }); // public direct
compactVerify(input, opaqueKey); // unknown direct
