import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { getDB } from "@/lib/db";

export function getDb() {
  return drizzle(getDB().client, { schema });
}
