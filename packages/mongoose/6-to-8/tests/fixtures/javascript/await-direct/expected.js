import mongoose from "mongoose";
const schema = new mongoose.Schema({name: String}, {strictQuery: true});
const User = mongoose.model("User", schema);
async function job() {
  {
    const mongooseCallback = (err, rows) => {
      if (err) return fail(err);
      consume(rows);
    };
    let mongooseResult;
    let mongooseFailed = false;
    let mongooseError;
    try { mongooseResult = await User.find({name: "A"}); }
    catch (mongooseCaught) { mongooseFailed = true; mongooseError = mongooseCaught; }
    if (mongooseFailed) mongooseCallback(mongooseError);
    else mongooseCallback(null, mongooseResult);
  }
}
