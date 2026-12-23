// Banco Postgres temporário, só para o teste local. Os dados ficam em teste-local/dados.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "fs";

const dir = new URL("./dados", import.meta.url).pathname;
const pg = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "teste", port: 5439, persistent: true });
if (!existsSync(dir)) {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("psi");
} else {
  await pg.start();
}
console.log("BANCO PRONTO");
const parar = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", parar);
process.on("SIGTERM", parar);
setInterval(() => {}, 1 << 30);
