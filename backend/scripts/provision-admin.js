const readline = require("node:readline");
const config = require("../config/env");
const { SupabaseRepository } = require("../data/supabaseRepository");
const { AuthService } = require("../services/authService");

function ask(question) {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => terminal.question(question, (answer) => {
    terminal.close();
    resolve(answer);
  }));
}

function askHidden(question) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== "function") {
    return Promise.reject(new Error("Admin password input requires an interactive terminal."));
  }

  process.stdout.write(question);
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error) => {
      input.off("data", onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      const key = chunk.toString("utf8");
      if (key === "\u0003") return finish(new Error("Admin provisioning cancelled."));
      if (key === "\r" || key === "\n") return finish();
      if (key === "\u007f" || key === "\b") {
        value = value.slice(0, -1);
        return;
      }
      if (!/[\u0000-\u001f\u007f]/.test(key)) value += key;
    };

    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

async function main() {
  if (config.storageProvider !== "supabase") {
    throw new Error("Set DATA_PROVIDER=supabase before provisioning a persistent admin account.");
  }
  if (!config.supabaseUrl || !config.supabaseSecretKey) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY before provisioning an admin account.");
  }
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Run admin provisioning from an interactive terminal for hidden password input.");
  }

  const username = await ask("Unique Admin username: ");
  const name = await ask("Admin display name: ");
  const password = await askHidden("New admin password (hidden, minimum 12 characters): ");
  const confirmation = await askHidden("Confirm admin password (hidden): ");
  if (password !== confirmation) throw new Error("The entered passwords do not match.");

  const authService = new AuthService(new SupabaseRepository());
  const result = await authService.provisionAdmin({ name, username, password });
  console.log(`Admin account created successfully (${result.user.id}).`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});