import mongoose from "mongoose";
const schema = new mongoose.Schema({name: String, email: {type: String, unique: true}, profile: {city: String}}, {strict: false});
schema.index({name: 1, "profile.city": 1});
schema.pre("save", function() {});
const Person = mongoose.model("Person", schema);
Person.find({name: "Lee"}).sort({name: 1}).exec();
