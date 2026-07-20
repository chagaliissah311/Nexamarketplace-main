import fs from "fs";
import pg from "pg";
const { Client } = pg;
const env = fs.readFileSync(".env", "utf8");
const match = env.match(/^DATABASE_URL="?(.*?)"?$/m);
if (!match) {
  console.error("DATABASE_URL not found in .env");
  process.exit(1);
}
const client = new Client({ connectionString: match[1] });
const sql = fs.readFileSync("./add_education_models.sql", "utf8");
const statements = sql
  .split(/;\s*\n/)
  .map((stmt) => stmt.trim())
  .filter(Boolean);

try {
  await client.connect();
  for (const statement of statements) {
    console.log(`Executing: ${statement.slice(0, 60).replace(/\n/g, " ")}...`);
    await client.query(statement);
  }
  console.log("Schema changes applied successfully.");
} catch (err) {
  console.error("ERROR:", err.message);
  process.exit(1);
} finally {
  await client.end();
}
