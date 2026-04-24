const crypto = require("crypto");

const TOKEN_TTL_HOURS = Number(process.env.TOKEN_TTL_HOURS || 24 * 14);
const TOKEN_SECRET = process.env.TOKEN_SECRET || "dev-b2b-secret";

function base64UrlEncode(value) {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(value) {
  return crypto.createHmac("sha256", TOKEN_SECRET).update(value).digest("base64url");
}

function tokenPayload(user) {
  return {
    role: user.role,
    id: user.id,
    nonce: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000,
  };
}

function tokenForUser(user) {
  const payload = tokenPayload(user);
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(encoded);
  return `${encoded}.${signature}`;
}

function publicUser(user) {
  const clone = { ...user };
  delete clone.password;
  return clone;
}

async function getAuthUser(req, repository) {
  const token = req.headers["x-auth-token"];
  if (!token || typeof token !== "string") return null;

  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  if (sign(encoded) !== signature) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload.role || !payload.id || !payload.exp) return null;
    if (payload.exp < Date.now()) return null;
    return repository.findUserByRoleAndId(payload.role, payload.id);
  } catch {
    return null;
  }
}

function requireRole(res, user, roles, send) {
  if (!user || !roles.includes(user.role)) {
    send(res, 401, { error: "Unauthorized" });
    return false;
  }
  return true;
}

module.exports = {
  tokenForUser,
  publicUser,
  getAuthUser,
  requireRole,
};
