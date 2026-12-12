import {Schema as Shape, model as build} from "mongoose";
const schema = new Shape({a: String});
const Record = build("Record", schema);
function unrelated(Record) { Record.find({a: 1}); }
const client = unrelated;
client.find({a: 1});
