import { Router, type IRouter } from "express";
import healthRouter from "./health";
import studioRouter from "./studio";
import telegramRouter from "./telegram";

const router: IRouter = Router();

router.use(healthRouter);
router.use(telegramRouter);
router.use(studioRouter);

export default router;
