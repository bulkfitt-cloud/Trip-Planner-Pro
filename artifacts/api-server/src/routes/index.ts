import { Router, type IRouter } from "express";
import healthRouter from "./health";
import tripsRouter from "./trips";
import savedTripsRouter from "./savedTrips";
import entitlementsRouter from "./entitlements";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(tripsRouter);
router.use(savedTripsRouter);
router.use(entitlementsRouter);
router.use(adminRouter);

export default router;
