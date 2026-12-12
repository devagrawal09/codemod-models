import {Schema, model} from "mongoose";
const schema = new Schema({region: String, name: String, label:String});
schema.index({region:1, name:1});
const User = model("User", schema);
User.find({name:"A"});
User.find({region:"N", name:"A"});
User.find({label:"L"});
