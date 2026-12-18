import { pgTable, text, serial, timestamp, integer, real, jsonb, date, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const workersTable = pgTable("workers", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().default("guest"),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertWorkerSchema = createInsertSchema(workersTable).omit({ id: true, createdAt: true });
export type InsertWorker = z.infer<typeof insertWorkerSchema>;
export type Worker = typeof workersTable.$inferSelect;

export const gardenOwnersTable = pgTable("garden_owners", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().default("guest"),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertGardenOwnerSchema = createInsertSchema(gardenOwnersTable).omit({ id: true, createdAt: true });
export type InsertGardenOwner = z.infer<typeof insertGardenOwnerSchema>;
export type GardenOwner = typeof gardenOwnersTable.$inferSelect;

export const harvestRecordsTable = pgTable("harvest_records", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().default("guest"),
  workerId: integer("worker_id").notNull().references(() => workersTable.id, { onDelete: "cascade" }),
  gardenOwnerId: integer("garden_owner_id").notNull().references(() => gardenOwnersTable.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  columns: jsonb("columns").notNull().$type<number[][]>(),
  totalKg: real("total_kg").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  unique("unique_worker_garden_date").on(t.workerId, t.gardenOwnerId, t.date),
]);

export const insertHarvestRecordSchema = createInsertSchema(harvestRecordsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertHarvestRecord = z.infer<typeof insertHarvestRecordSchema>;
export type HarvestRecord = typeof harvestRecordsTable.$inferSelect;
