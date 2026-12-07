const jwt = require("jsonwebtoken");

const key = process.env.SIGNING_KEY;

function issueToken(sub) {
  return jwt.sign({ sub }, key, { algorithm: "RS256" });
}

function legacyToken(sub) {
  return jwt.sign({ sub }, key, { algorithm: "ES256" });
}

const bootToken = jwt.sign({ sub: "boot" }, key, { algorithm: "PS256" });

module.exports = { issueToken, bootToken };
