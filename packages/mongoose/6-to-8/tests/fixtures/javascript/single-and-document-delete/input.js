import mongoose from "mongoose";
const schema = new mongoose.Schema({name: String}, {strictQuery: true});
const User = mongoose.model("User", schema);
async function job() {
  await User.remove({name: "A"}, {single: true});
  const doc = new User({name: "A"});
  await doc.remove();
}
