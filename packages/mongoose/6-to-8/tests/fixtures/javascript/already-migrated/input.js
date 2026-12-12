import { model, Schema } from "mongoose";
const schema = new Schema({name: String}, {strictQuery: true});
const User = model("User", schema);
const user = await User.findOne({name: "N"});
await User.deleteOne({name: "N"});
