import {Schema} from "mongoose";
const a = new Schema({tag: String});
const b = new Schema({}, {strict: false});
