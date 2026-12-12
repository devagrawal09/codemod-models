const mongoose = require("mongoose");
const schema = new mongoose.Schema({email: String}, {strictQuery: false});
const User = mongoose.model("User", schema);
async function job() {
  User.find().lean().exec((err, rows) => { done(err, rows); });
}
