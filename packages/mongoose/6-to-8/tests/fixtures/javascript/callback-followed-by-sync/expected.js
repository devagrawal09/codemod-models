/* TODO(mongoose-6-to-8): Review callback-only calls that are not a terminal two-argument arrow callback in an already-async function; preserve scheduling and error handling. */
import { model, Schema } from "mongoose";
const schema = new Schema({name: String}, {strictQuery: true});
const User = model("User", schema);
async function job() {
  User.find({name: "A"}, (err, rows) => { done(err, rows); });
  keepGoing();
}
