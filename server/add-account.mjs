import { openStore } from "./store.mjs";

const [username, role, name] = process.argv.slice(2);
let password = "";
for await (const chunk of process.stdin) password += chunk;
const store = openStore(process.env.COMPASS_DB || "compass.sqlite");
try {
  store.addAccount(username, name, role, password.replace(/\r?\n$/, ""));
  console.log(`Added ${role} account ${username}`);
} finally {
  store.close();
}
