const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const Local = mongoose.model("Local", new mongoose.Schema({value: Number}));
Local.find({value: 1}, (err, rows) => { consume(rows); });
Local.remove({value: 1});
