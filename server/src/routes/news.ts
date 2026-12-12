import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { handle } from "../middleware/errors";
import * as news from "../managers/newsManager";

const router = Router();
router.use(requireAuth);

router.get("/", handle(async (req, res) => res.json(await news.offersSeen(req.user!.id))));
router.post("/offers-seen", handle(async (req, res) => res.json(await news.markOffersSeen(req.user!.id))));

export default router;
