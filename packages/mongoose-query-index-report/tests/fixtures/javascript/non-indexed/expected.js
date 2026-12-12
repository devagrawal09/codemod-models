import mongoose from "mongoose";
const schema = new mongoose.Schema({name: String, email: {type: String, unique: true}});
const User = mongoose.model("User", schema);
User.find({name: "A", email: "a@b"}).lean().exec();
