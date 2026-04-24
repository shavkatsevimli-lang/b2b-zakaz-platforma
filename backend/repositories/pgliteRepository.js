const fs = require("fs");
const path = require("path");

class PGliteRepository {
  constructor(options = {}) {
    this.dataDir = options.dataDir || process.env.PGLITE_DATA_DIR || path.join(__dirname, "..", "runtime", "pglite");
    this.db = null;
  }

  async getDb() {
    if (this.db) return this.db;
    fs.mkdirSync(this.dataDir, { recursive: true });
    const mod = await import("@electric-sql/pglite");
    this.db = new mod.PGlite(this.dataDir);
    return this.db;
  }

  async ensureSchema() {
    const db = await this.getDb();
    await db.exec(`
      create table if not exists app_state (
        state_key text primary key,
        payload text not null,
        updated_at text not null default CURRENT_TIMESTAMP
      )
    `);

    const existing = await db.query("select state_key from app_state where state_key = 'main'");
    if (!existing.rows.length) {
      const seedPath = path.join(__dirname, "..", "data", "db.json");
      const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
      await db.query(
        "insert into app_state (state_key, payload) values ($1, $2)",
        [
          "main",
          JSON.stringify(seed),
        ]
      );
    }
  }

  async read() {
    await this.ensureSchema();
    const db = await this.getDb();
    const result = await db.query("select payload from app_state where state_key = 'main'");
    return JSON.parse(result.rows[0].payload);
  }

  async write(data) {
    await this.ensureSchema();
    const db = await this.getDb();
    await db.query(
      "update app_state set payload = $1, updated_at = CURRENT_TIMESTAMP where state_key = 'main'",
      [JSON.stringify(data)]
    );
  }

  async mutate(mutator) {
    const db = await this.read();
    const result = await mutator(db);
    await this.write(db);
    return result;
  }

  async findUserByRoleAndId(role, id) {
    const db = await this.read();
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

  async close() {
    if (this.db) {
      await this.db.close();
      this.db = null;
    }
  }
}

module.exports = {
  PGliteRepository,
};
