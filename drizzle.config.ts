import { defineConfig } from "drizzle-kit";

// `pnpm db:migrate` applies drizzle/ migrations to the Turso database named in the environment.
export default defineConfig({
  out: "./drizzle",
  schema: "./db/schema.ts",
  dialect: "turso",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
});
