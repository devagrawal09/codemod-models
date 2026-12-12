import m from "mongoose";
const schema = new m.Schema({name:String});
const User = m.model("User", schema);
User.find({name:"A", ...more});
User.find({doesNotExist:true});
User.findById("foo");
