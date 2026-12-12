import { Person as User } from "./model.js";
User.find({name:"Lee",email:"a@b"}).exec();
