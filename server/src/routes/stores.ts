import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { handle } from "../middleware/errors";
import * as stores from "../managers/storeManager";

const router = Router();
router.use(requireAuth);

router.get("/", handle(async (req, res) => res.json(await stores.levels(req.user!.id))));
router.put("/", handle(async (req, res) => res.json(await stores.save(req.user!.id, req.body))));

export default router;
