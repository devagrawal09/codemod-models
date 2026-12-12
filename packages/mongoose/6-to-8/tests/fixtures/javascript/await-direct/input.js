import mongoose from "mongoose";
const schema = new mongoose.Schema({name: String}, {strictQuery: true});
const User = mongoose.model("User", schema);
async function job() {
  User.find({name: "A"}, (err, rows) => {
    if (err) return fail(err);
    consume(rows);
  });
}
