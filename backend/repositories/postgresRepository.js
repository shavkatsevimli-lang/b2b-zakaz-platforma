const { Pool } = require("pg");

class PostgresRepository {
  constructor(options = {}) {
    const connectionString = options.connectionString || process.env.DATABASE_URL;
    this.pool = new Pool({
      connectionString,
      ssl: process.env.PG_SSL === "true" ? { rejectUnauthorized: false } : false,
    });
  }

  async ensureSchema() {
    await this.pool.query(`
      create table if not exists app_state (
        state_key text primary key,
        payload jsonb not null,
        updated_at timestamptz not null default now()
      )
    `);

    const existing = await this.pool.query("select state_key from app_state where state_key = 'main'");
    if (existing.rowCount === 0) {
      await this.pool.query(
        "insert into app_state (state_key, payload) values ('main', $1::jsonb)",
        [
          JSON.stringify({
            users: [],
            stores: [],
            couriers: [],
            products: [],
            orders: [],
            notifications: [],
          }),
        ]
      );
    }
  }

  async read() {
    await this.ensureSchema();
    const result = await this.pool.query("select payload from app_state where state_key = 'main'");
    return result.rows[0].payload;
  }

  async write(data) {
    await this.ensureSchema();
    await this.pool.query(
      "update app_state set payload = $1::jsonb, updated_at = now() where state_key = 'main'",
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
    await this.pool.end();
  }
}

module.exports = {
  PostgresRepository,
};
