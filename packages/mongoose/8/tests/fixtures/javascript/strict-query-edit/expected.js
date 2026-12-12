import mongoose from "mongoose";
mongoose.set("debug", true);
const LocalEdit = new mongoose.Schema({name: String}, {strict: false});
