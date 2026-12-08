import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { handle, HttpError } from "../middleware/errors";
import * as notifications from "../managers/notificationManager";
import { pushConfigured, sendToUser } from "../notifications/notifier";

const router = Router();
router.use(requireAuth);

router.get("/", handle(async (req, res) => res.json(await notifications.settings(req.user!.id))));
router.put("/", handle(async (req, res) => res.json(await notifications.save(req.user!.id, req.body))));
router.post(
  "/devices",
  handle(async (req, res) => {
    await notifications.addDevice(req.user!.id, req.body);
    res.status(201).json({});
  })
);
router.delete(
  "/devices",
  handle(async (req, res) => {
    await notifications.removeDevice(req.user!.id, req.body);
    res.status(204).end();
  })
);
/** A test notification to every device of the user, to see that it works. */
router.post(
  "/test",
  handle(async (req, res) => {
    if (!pushConfigured()) throw new HttpError(503, "Notifications are not set up on this server");
    const delivered = await sendToUser(req.user!.id, {
      title: "Baskit",
      body: "Notifications work on this device.",
      url: "/profile",
    });
    if (!delivered) throw new HttpError(409, "No device with notifications on");
    res.json({ delivered });
  })
);

export default router;
