/* TODO(mongoose-6-to-8): Review callback-only calls that are not a terminal two-argument arrow callback in an already-async function; preserve scheduling and error handling. */
const m = require("mongoose");
const schema = new m.Schema({name: String}, {strictQuery: true});
const User = m.model("User", schema);
function task(done) {
  return User.find({name: "A"}, done);
}
