import dotenv from "dotenv";
import path from "node:path";
import { seedAll } from "../lib/seed-data";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local"), override: true });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function main() {
  console.log("Setting up schema and seeding ShifaCare demo data...");
  await seedAll();
  console.log("Seed complete: 3 doctors, 8 accounts, 3 booked appointments.");
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
