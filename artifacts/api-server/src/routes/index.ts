import { Router, type IRouter } from "express";
import healthRouter from "./health";
import tripsRouter from "./trips";
import entitlementsRouter from "./entitlements";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tripsRouter);
router.use(entitlementsRouter);

export default router;
