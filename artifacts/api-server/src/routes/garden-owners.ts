import { Router, type IRouter } from "express";
import { db, gardenOwnersTable, insertGardenOwnerSchema } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

function getUserId(req: any): string {
  return (req.headers["x-user-id"] as string) || "guest";
}

router.get("/garden-owners", async (req, res) => {
  const userId = getUserId(req);
  const owners = await db.select().from(gardenOwnersTable)
    .where(eq(gardenOwnersTable.userId, userId))
    .orderBy(gardenOwnersTable.createdAt);
  res.json(owners);
});

router.post("/garden-owners", async (req, res) => {
  const userId = getUserId(req);
  const parsed = insertGardenOwnerSchema.safeParse({ ...req.body, userId });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }
  const [owner] = await db.insert(gardenOwnersTable).values(parsed.data).returning();
  res.status(201).json(owner);
});

router.put("/garden-owners/:id", async (req, res) => {
  const id = Number(req.params.id);
  const userId = getUserId(req);
  const parsed = insertGardenOwnerSchema.safeParse({ ...req.body, userId });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }
  const [owner] = await db.update(gardenOwnersTable).set(parsed.data)
    .where(and(eq(gardenOwnersTable.id, id), eq(gardenOwnersTable.userId, userId)))
    .returning();
  if (!owner) {
    res.status(404).json({ error: "Garden owner not found" });
    return;
  }
  res.json(owner);
});

router.delete("/garden-owners/:id", async (req, res) => {
  const id = Number(req.params.id);
  const userId = getUserId(req);
  await db.delete(gardenOwnersTable)
    .where(and(eq(gardenOwnersTable.id, id), eq(gardenOwnersTable.userId, userId)));
  res.status(204).send();
});

export default router;
