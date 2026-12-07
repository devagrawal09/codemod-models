import { Client } from "demo-db";
import type { Client as ClientType } from "demo-db";

export class Initialized {
  private db = new Client();
  find(text: string) {
    return this.db.run(text);
  }
}

export class AssignedInConstructor {
  private db;
  constructor(url: string) {
    this.db = new Client(url);
  }
  find(text: string) {
    return this.db.run(text);
  }
}

export class DeclaredThenAssigned {
  private db: ClientType;
  constructor(url: string) {
    this.db = new Client(url);
  }
  find(text: string) {
    return this.db.run(text);
  }
}

export class AssignedLater {
  private db?: ClientType;
  open() {
    this.db = new Client();
  }
  find(text: string) {
    return this.db!.run(text);
  }
}

export class ParameterProperty {
  constructor(private readonly db: ClientType) {}
  find(text: string) {
    return this.db.run(text);
  }
}

export class PrivateName {
  #db;
  constructor() {
    this.#db = new Client();
  }
  find(text: string) {
    return this.#db.run(text);
  }
}

export class NotTheLibrary {
  private db = { run: (text: string) => text.length };
  find(text: string) {
    return this.db.run(text);
  }
}
