const { Schema, model: build } = require("mongoose");
const schema = new Schema({a: Number});
const Item = build("Item", schema);
await Item.findById("abc");
