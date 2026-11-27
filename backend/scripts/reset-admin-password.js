const readline = require("node:readline");
const config = require("../config/env");
const { SupabaseRepository } = require("../data/supabaseRepository");
const { resetExistingAdminPassword } = require("../services/adminPasswordResetService");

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
    return Promise.reject(new Error("Password input requires an interactive terminal."));
  }

  input.setEncoding("utf8");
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
      for (const key of chunk) {
        if (key === "\u0003" || key === "\u0004") {
          return finish(new Error("Password reset cancelled."));
        }
        if (key === "\r" || key === "\n") return finish();
        if (key === "\u007f" || key === "\b") {
          value = Array.from(value).slice(0, -1).join("");
        } else if (!/[\u0000-\u001f\u007f]/.test(key)) {
          value += key;
        }
      }
    };

    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

async function main() {
  if (config.storageProvider !== "supabase") {
    throw new Error("Set DATA_PROVIDER=supabase before resetting the persistent Admin password.");
  }
  if (!config.supabaseUrl || !config.supabaseSecretKey) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY before resetting the Admin password.");
  }
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Run the password reset from an interactive integrated terminal.");
  }

  console.log("This will update only the existing Supabase Admin account with username 'admin'.");
  const confirmation = await ask("Type RESET to continue: ");
  if (confirmation !== "RESET") {
    console.log("Password reset cancelled.");
    return;
  }

  const password = await askHidden("New Admin password (hidden, 12–72 bytes): ");
  const passwordConfirmation = await askHidden("Confirm new Admin password (hidden): ");
  if (password !== passwordConfirmation) {
    throw new Error("The entered passwords do not match.");
  }

  await resetExistingAdminPassword(new SupabaseRepository(), password);
  console.log("Password reset successfully for the existing Admin account.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { askHidden, main };
