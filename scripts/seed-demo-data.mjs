import { neon } from "@neondatabase/serverless";
import { ensureBaseraSchema } from "../api/neon-schema.mjs";
import { DEMO_POSTS, DEMO_PROPERTIES } from "../src/demo-data.mjs";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("DATABASE_URL is missing. Set it to the Neon Postgres connection string, then run npm run seed:demo again.");
  process.exit(1);
}

const sql = neon(databaseUrl);
await ensureBaseraSchema(sql);

// This synthetic account only satisfies the listings table's owner foreign key.
// It has no usable login credentials and does not correspond to a real person.
const demoOwnerPhone = "basera-demo-seed-owner";
await sql`INSERT INTO basera_accounts (phone, name, role, persona, subscription_active, plan)
  VALUES (${demoOwnerPhone}, 'Basera Demo Listings', 'lister', 'student', false, 'Demo seed data')
  ON CONFLICT (phone) DO NOTHING`;

const insertedProperties = await sql`INSERT INTO basera_properties (id, owner_phone, data)
  SELECT (item->>'id')::uuid, ${demoOwnerPhone}, item
  FROM jsonb_array_elements(${JSON.stringify(DEMO_PROPERTIES)}::jsonb) AS records(item)
  ON CONFLICT (id) DO NOTHING
  RETURNING id`;

const insertedPosts = await sql`INSERT INTO basera_posts (id, data)
  SELECT (item->>'id')::uuid, item
  FROM jsonb_array_elements(${JSON.stringify(DEMO_POSTS)}::jsonb) AS records(item)
  ON CONFLICT (id) DO NOTHING
  RETURNING id`;

console.log(`Inserted ${insertedProperties.length} sample listings (60 Bengaluru, 25 Delhi NCR, 15 Pune).`);
console.log(`Inserted ${insertedPosts.length} sample community posts.`);
console.log("Existing records with the same seed IDs were left unchanged; running the seed again is safe.");
