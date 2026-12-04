const { Client } = require("demo-db");

class Store {
  constructor() {
    this.db = new Client();
  }
  find(text) {
    return this.db.run(text);
  }
}

module.exports = { Store };
