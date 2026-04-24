const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { Pool } = require("pg");

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const escapedCommand = command.replace(/'/g, "''");
    const escapedArgs = args.map((arg) => `'${String(arg).replace(/'/g, "''")}'`).join(" ");
    const shellLine = `& '${escapedCommand}' ${escapedArgs}`.trim();

    const child = spawn("powershell.exe", ["-NoProfile", "-Command", shellLine], {
      cwd: options.cwd,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });

    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      reject(new Error(stderr || stdout || `Command failed: ${command}`));
    });
  });
}

async function startEmbeddedPostgres() {
  const root = path.join(__dirname, "..", "..");
  const binDir = path.join(root, "node_modules", "@embedded-postgres", "windows-x64", "native", "bin");
  const initdbExe = path.join(binDir, "initdb.exe");
  const pgCtlExe = path.join(binDir, "pg_ctl.exe");
  const databaseDir = path.join(__dirname, "..", "runtime", "postgres");
  const logFile = path.join(databaseDir, "postgres.log");
  const passwordFile = path.join(databaseDir, "pw.txt");
  const user = process.env.EMBEDDED_POSTGRES_USER || "postgres";
  const password = process.env.EMBEDDED_POSTGRES_PASSWORD || "postgres";
  const port = String(process.env.EMBEDDED_POSTGRES_PORT || "5432");
  const databaseName = process.env.EMBEDDED_POSTGRES_DB || "b2b_zakaz";

  fs.mkdirSync(databaseDir, { recursive: true });
  fs.writeFileSync(passwordFile, password, "utf8");

  if (!fs.existsSync(path.join(databaseDir, "PG_VERSION"))) {
    await runCommand(initdbExe, [
      "-D",
      databaseDir,
      "-U",
      user,
      "-A",
      "password",
      `--pwfile=${passwordFile}`,
      "--locale=C",
    ]);
  }

  await runCommand(pgCtlExe, [
    "-D",
    databaseDir,
    "-l",
    logFile,
    "-o",
    `-p ${port}`,
    "start",
    "-w",
  ]);

  process.env.DATABASE_URL =
    process.env.DATABASE_URL || `postgresql://${user}:${password}@localhost:${port}/${databaseName}`;

  const adminUrl = `postgresql://${user}:${password}@localhost:${port}/postgres`;
  const adminPool = new Pool({ connectionString: adminUrl, ssl: false });
  const dbPath = path.join(__dirname, "..", "data", "db.json");
  const seed = JSON.parse(fs.readFileSync(dbPath, "utf8"));

  await adminPool.query(`create database ${databaseName}`).catch(() => {});
  await adminPool.end();

  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: false });

  await pool.query(`
    create table if not exists app_state (
      state_key text primary key,
      payload jsonb not null,
      updated_at timestamptz not null default now()
    )
  `);

  const existing = await pool.query("select state_key from app_state where state_key = 'main'");
  if (existing.rowCount === 0) {
    await pool.query(
      "insert into app_state (state_key, payload) values ('main', $1::jsonb)",
      [JSON.stringify(seed)]
    );
  }

  await pool.end();
  fs.rmSync(passwordFile, { force: true });

  return {
    stop: async () => {
      await runCommand(pgCtlExe, ["-D", databaseDir, "stop", "-m", "fast"]).catch(() => {});
    },
  };
}

module.exports = {
  startEmbeddedPostgres,
};
