const bcrypt = require("bcryptjs");
const { normalizeUsername } = require("../validators/common");

const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD_ROUNDS = 12;

async function resetExistingAdminPassword(repository, password) {
  if (typeof password !== "string" ||
      Buffer.byteLength(password, "utf8") < 12 ||
      Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Admin passwords must be 12–72 bytes.");
  }

  const existing = await repository.getUserByUsername(ADMIN_USERNAME);
  if (!existing || existing.role !== "admin" ||
      existing.active !== true ||
      normalizeUsername(existing.username) !== ADMIN_USERNAME ||
      typeof existing.id !== "string" || !existing.id) {
    throw new Error("The existing Admin account 'admin' was not found; no account was changed.");
  }

  const passwordHash = await bcrypt.hash(password, ADMIN_PASSWORD_ROUNDS);
  const updated = await repository.updateAdminPassword(existing.id, passwordHash);
  if (!updated || updated.id !== existing.id || updated.role !== "admin" ||
      updated.active !== true ||
      normalizeUsername(updated.username) !== ADMIN_USERNAME) {
    throw new Error("The existing Admin account could not be updated safely.");
  }

  const saved = await repository.getUserById(existing.id);
  if (!saved || saved.id !== existing.id || saved.role !== "admin" ||
      saved.active !== true ||
      normalizeUsername(saved.username) !== ADMIN_USERNAME ||
      !(await bcrypt.compare(password, saved.passwordHash))) {
    throw new Error("Password reset verification failed.");
  }
}

module.exports = { resetExistingAdminPassword };
