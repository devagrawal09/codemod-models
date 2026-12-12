const m = require("mongoose");
const schema = new m.Schema({name: String}, {strictQuery: true});
const User = m.model("User", schema);
function task(done) {
  return User.find({name: "A"}, done);
}
