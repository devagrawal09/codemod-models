/* TODO(mongoose-6-to-8): Review remove(): model calls may delete many, and hooks or used results can change under deleteOne(). Review remove middleware and select document or query deleteOne hooks explicitly. */
import mongoose from "mongoose";
const schema = new mongoose.Schema({name: String}, {strictQuery: false});
schema.pre("remove", function(next) { next(); });
const User = mongoose.model("User", schema);
async function job() {
  await User.remove({name: "A"});
  const confirmation = await User.remove({name: "A"}, {single: true});
  return confirmation;
}
