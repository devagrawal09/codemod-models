import { model, Schema } from "mongoose";
const schema = new Schema({name: String}, {strictQuery: true});
const User = model("User", schema);
async function job() {
  User.find({name: "A"}, (err, rows) => { done(err, rows); });
  keepGoing();
}
