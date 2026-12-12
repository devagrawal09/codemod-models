import mongoose from "mongoose";
mongoose.set("strictQuery", true);
const schema = new mongoose.Schema({name: String});
unrelated.find({name: "N"}, callback);
