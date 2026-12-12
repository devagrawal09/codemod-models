const mongoose = require("mongoose");
const schema = new mongoose.Schema({email: String}, {strictQuery: false});
const User = mongoose.model("User", schema);
async function job() {
  {
    const mongooseCallback = (err, rows) => { done(err, rows); };
    let mongooseResult;
    let mongooseFailed = false;
    let mongooseError;
    try { mongooseResult = await User.find().lean().exec(); }
    catch (mongooseCaught) { mongooseFailed = true; mongooseError = mongooseCaught; }
    if (mongooseFailed) mongooseCallback(mongooseError);
    else mongooseCallback(null, mongooseResult);
  }
}
