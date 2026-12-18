import { Router, type IRouter } from "express";
import { db, harvestRecordsTable, workersTable, gardenOwnersTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { z } from "zod";

const router: IRouter = Router();

function getUserId(req: any): string {
  return (req.headers["x-user-id"] as string) || "guest";
}

const createRecordSchema = z.object({
  workerId: z.number().int(),
  gardenOwnerId: z.number().int(),
  date: z.string(),
  columns: z.array(z.array(z.number())),
});

function computeTotal(columns: number[][]): number {
  return columns.reduce((sum, col) => sum + col.reduce((s, v) => s + (v || 0), 0), 0);
}

async function getRecordWithRelations(id: number) {
  const [record] = await db
    .select({
      id: harvestRecordsTable.id,
      userId: harvestRecordsTable.userId,
      workerId: harvestRecordsTable.workerId,
      gardenOwnerId: harvestRecordsTable.gardenOwnerId,
      date: harvestRecordsTable.date,
      columns: harvestRecordsTable.columns,
      totalKg: harvestRecordsTable.totalKg,
      createdAt: harvestRecordsTable.createdAt,
      updatedAt: harvestRecordsTable.updatedAt,
      worker: {
        id: workersTable.id,
        name: workersTable.name,
        createdAt: workersTable.createdAt,
      },
      gardenOwner: {
        id: gardenOwnersTable.id,
        name: gardenOwnersTable.name,
        createdAt: gardenOwnersTable.createdAt,
      },
    })
    .from(harvestRecordsTable)
    .leftJoin(workersTable, eq(harvestRecordsTable.workerId, workersTable.id))
    .leftJoin(gardenOwnersTable, eq(harvestRecordsTable.gardenOwnerId, gardenOwnersTable.id))
    .where(eq(harvestRecordsTable.id, id));
  return record;
}

router.get("/records", async (req, res) => {
  const userId = getUserId(req);
  const workerId = req.query.workerId ? Number(req.query.workerId) : undefined;
  const gardenOwnerId = req.query.gardenOwnerId ? Number(req.query.gardenOwnerId) : undefined;

  const conditions = [eq(harvestRecordsTable.userId, userId)];
  if (workerId !== undefined) conditions.push(eq(harvestRecordsTable.workerId, workerId));
  if (gardenOwnerId !== undefined) conditions.push(eq(harvestRecordsTable.gardenOwnerId, gardenOwnerId));

  const records = await db
    .select({
      id: harvestRecordsTable.id,
      userId: harvestRecordsTable.userId,
      workerId: harvestRecordsTable.workerId,
      gardenOwnerId: harvestRecordsTable.gardenOwnerId,
      date: harvestRecordsTable.date,
      columns: harvestRecordsTable.columns,
      totalKg: harvestRecordsTable.totalKg,
      createdAt: harvestRecordsTable.createdAt,
      updatedAt: harvestRecordsTable.updatedAt,
      worker: {
        id: workersTable.id,
        name: workersTable.name,
        createdAt: workersTable.createdAt,
      },
      gardenOwner: {
        id: gardenOwnersTable.id,
        name: gardenOwnersTable.name,
        createdAt: gardenOwnersTable.createdAt,
      },
    })
    .from(harvestRecordsTable)
    .leftJoin(workersTable, eq(harvestRecordsTable.workerId, workersTable.id))
    .leftJoin(gardenOwnersTable, eq(harvestRecordsTable.gardenOwnerId, gardenOwnersTable.id))
    .where(and(...conditions))
    .orderBy(sql`${harvestRecordsTable.date} desc`);

  res.json(records);
});

router.post("/records", async (req, res) => {
  const userId = getUserId(req);
  const parsed = createRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }
  const { workerId, gardenOwnerId, date, columns } = parsed.data;
  const totalKg = computeTotal(columns);

  const [record] = await db
    .insert(harvestRecordsTable)
    .values({ userId, workerId, gardenOwnerId, date, columns, totalKg })
    .onConflictDoUpdate({
      target: [harvestRecordsTable.workerId, harvestRecordsTable.gardenOwnerId, harvestRecordsTable.date],
      set: { columns, totalKg, updatedAt: new Date() },
    })
    .returning();

  const withRelations = await getRecordWithRelations(record.id);
  res.status(201).json(withRelations);
});

router.put("/records/:id", async (req, res) => {
  const id = Number(req.params.id);
  const userId = getUserId(req);
  const parsed = createRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }
  const { workerId, gardenOwnerId, date, columns } = parsed.data;
  const totalKg = computeTotal(columns);

  const [record] = await db
    .update(harvestRecordsTable)
    .set({ workerId, gardenOwnerId, date, columns, totalKg, updatedAt: new Date() })
    .where(and(eq(harvestRecordsTable.id, id), eq(harvestRecordsTable.userId, userId)))
    .returning();

  if (!record) {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  const withRelations = await getRecordWithRelations(record.id);
  res.json(withRelations);
});

router.delete("/records/:id", async (req, res) => {
  const id = Number(req.params.id);
  const userId = getUserId(req);
  await db.delete(harvestRecordsTable)
    .where(and(eq(harvestRecordsTable.id, id), eq(harvestRecordsTable.userId, userId)));
  res.status(204).send();
});

export default router;
