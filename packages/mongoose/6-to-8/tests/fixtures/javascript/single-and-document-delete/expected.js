import mongoose from "mongoose";
const schema = new mongoose.Schema({name: String}, {strictQuery: true});
const User = mongoose.model("User", schema);
async function job() {
  await User.deleteOne({name: "A"});
  const doc = new User({name: "A"});
  await doc.deleteOne();
}
