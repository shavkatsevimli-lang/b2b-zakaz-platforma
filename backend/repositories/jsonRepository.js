const fs = require("fs");
const path = require("path");

class JsonRepository {
  constructor(dbPath = path.join(__dirname, "..", "data", "db.json")) {
    this.dbPath = dbPath;
  }

  read() {
    return JSON.parse(fs.readFileSync(this.dbPath, "utf8"));
  }

  write(data) {
    fs.writeFileSync(this.dbPath, JSON.stringify(data, null, 2));
  }

  mutate(mutator) {
    const db = this.read();
    const result = mutator(db) ?? db;
    this.write(db);
    return result;
  }

  findUserByRoleAndId(role, id) {
    const db = this.read();
    if (role === "admin") {
      const user = db.users.find((u) => u.id === id);
      return user ? { ...user, role: "admin" } : null;
    }
    if (role === "store") {
      const user = db.stores.find((u) => u.id === id);
      return user ? { ...user, role: "store" } : null;
    }
    if (role === "courier") {
      const user = db.couriers.find((u) => u.id === id);
      return user ? { ...user, role: "courier" } : null;
    }
    return null;
  }
}

module.exports = {
  JsonRepository,
};
