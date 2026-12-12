import {Schema, model} from "mongoose";
const schema = new Schema({name: String, email: {type: String, unique: true}});
export const Person = model("Person", schema);
