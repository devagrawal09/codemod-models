/* TODO(mongoose-6-to-8): Review effective strictQuery: Mongoose 8 defaults to false; v6 inherited strict. Set it explicitly after checking global overrides. Review effective strictQuery: Mongoose 8 defaults to false; v6 inherited strict (this schema declares strict:false). Set it explicitly after checking global overrides. */
import {Schema} from "mongoose";
const a = new Schema({tag: String});
const b = new Schema({}, {strict: false});
