import { Router, type IRouter } from "express";
import { db, workersTable, insertWorkerSchema } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function getUserId(req: any): string {
  return (req.headers["x-user-id"] as string) || "guest";
}

router.get("/workers", async (req, res) => {
  const userId = getUserId(req);
  const workers = await db.select().from(workersTable)
    .where(eq(workersTable.userId, userId))
    .orderBy(workersTable.createdAt);
  res.json(workers);
});

router.post("/workers", async (req, res) => {
  const userId = getUserId(req);
  const parsed = insertWorkerSchema.safeParse({ ...req.body, userId });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }
  const [worker] = await db.insert(workersTable).values(parsed.data).returning();
  res.status(201).json(worker);
});

router.put("/workers/:id", async (req, res) => {
  const id = Number(req.params.id);
  const userId = getUserId(req);
  const parsed = insertWorkerSchema.safeParse({ ...req.body, userId });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }
  const [worker] = await db.update(workersTable).set(parsed.data)
    .where(and(eq(workersTable.id, id), eq(workersTable.userId, userId)))
    .returning();
  if (!worker) {
    res.status(404).json({ error: "Worker not found" });
    return;
  }
  res.json(worker);
});

router.delete("/workers/:id", async (req, res) => {
  const id = Number(req.params.id);
  const userId = getUserId(req);
  await db.delete(workersTable)
    .where(and(eq(workersTable.id, id), eq(workersTable.userId, userId)));
  res.status(204).send();
});

export default router;
