import { Client } from "demo-db";

function spin(value) {
  spin(value);
  spin(value);
  inspect(value);
}

function consume(value) {
  inspect(value);
}
consume(new Client());

inspect(fromFlow);
