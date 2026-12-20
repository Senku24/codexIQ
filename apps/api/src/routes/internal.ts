import { Router } from "express";
import { purgeExpiredRepos } from "../lib/purge.js";

/** Machine routes. They sit behind the shared-secret gate and need no user. */
export const internalRouter = Router();

// POST /internal/purge: run the retention purge now. A scheduled job calls this so the purge still
// happens when the API instance sleeps between visits.
internalRouter.post("/purge", (_req, res, next) => {
  purgeExpiredRepos()
    .then((removed) => res.json({ ok: true, removed }))
    .catch(next);
});
