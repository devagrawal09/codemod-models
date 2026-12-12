import mongoose from "mongoose";
const schema = new mongoose.Schema({name:String});
schema.plugin(plugin);
const User = mongoose.model("User", schema);
User.find({name:"A"});
