function deriveBaseUsername(source) {
  let value = String(source || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/(^[^a-z0-9]+|[^a-z0-9]+$)/g, "");
  if (value.length < 3) value = "admin";
  return value.slice(0, 32);
}

function planUsernameBackfill(profiles) {
  const planned = new Map();
  const reserved = new Set();
  const nonPortalUsernames = profiles.filter((profile) =>
    !["admin", "employee"].includes(profile.role) && profile.username !== null && profile.username !== undefined
  );
  for (const profile of nonPortalUsernames) {
    const normalized = String(profile.username).toLowerCase();
    if (reserved.has(normalized)) {
      throw new Error("Non-Admin/Employee usernames contain case-insensitive duplicates.");
    }
    reserved.add(normalized);
  }

  const candidates = profiles
    .filter((profile) => ["admin", "employee"].includes(profile.role))
    .sort((left, right) => {
      const leftMissing = left.username === null || left.username === undefined;
      const rightMissing = right.username === null || right.username === undefined;
      if (leftMissing !== rightMissing) return leftMissing ? 1 : -1;
      const leftId = String(left.id);
      const rightId = String(right.id);
      return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
    });

  for (const profile of candidates) {
    const existingUsername = typeof profile.username === "string" ? profile.username.trim() : "";
    const emailBase = typeof profile.email === "string" ? profile.email.split("@")[0] : "";
    const base = deriveBaseUsername(existingUsername || emailBase);
    let candidate = base;
    let suffix = 1;

    while (reserved.has(candidate.toLowerCase())) {
      suffix += 1;
      const suffixText = `-${suffix}`;
      if (suffixText.length > 30) throw new Error(`Unable to allocate a unique username for profile ${profile.id}.`);
      candidate = `${base.slice(0, 32 - suffixText.length)}${suffixText}`;
    }

    reserved.add(candidate.toLowerCase());
    planned.set(profile.id, candidate);
  }

  return profiles.map((profile) => planned.has(profile.id)
    ? { ...profile, username: planned.get(profile.id) }
    : { ...profile });
}

module.exports = { deriveBaseUsername, planUsernameBackfill };
