import m from "mongoose";
const a = new m.Schema({value:String});
const b = new m.Schema({value:{type:String,index:true}});
const A = m.model("A",a);
const B = m.model("B",b);
A.find({value:"a"});
B.find({value:"b"});
