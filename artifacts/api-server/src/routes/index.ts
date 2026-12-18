import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workersRouter from "./workers";
import gardenOwnersRouter from "./garden-owners";
import recordsRouter from "./records";

const router: IRouter = Router();

router.use(healthRouter);
router.use(workersRouter);
router.use(gardenOwnersRouter);
router.use(recordsRouter);

export default router;
