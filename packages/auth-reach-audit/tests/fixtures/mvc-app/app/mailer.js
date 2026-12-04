const nodemailer = require("nodemailer");
const transport = nodemailer.createTransport({});
exports.send = (to) => transport.sendMail({ to });
