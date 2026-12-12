import mongoose, {createConnection as open} from "mongoose";
const connection = open();
await connection.openUri("mongodb://localhost/dev");
const schema = new mongoose.Schema({active: Boolean}, {strictQuery: true});
const User = connection.model("User", schema);
const doc = new User({active: true});
await doc.save();
await connection.close();
