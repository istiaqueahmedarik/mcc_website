import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { jwt } from "hono/jwt";
import { jwtAuthOptions } from "../utils/jwtAuthOptions";
import {
  createSeatPlanAdminHandlers,
  type SeatPlanAdminStore,
} from "../controllers/seatPlanAdminController";

const MAX_REQUEST_BODY_BYTES = 3 * 1024 * 1024; // 3 MB envelope for 2 MB file + multipart/base64 overhead

export function createSeatPlanAdminRoute(store?: SeatPlanAdminStore) {
  const route = new Hono();
  const handlers = createSeatPlanAdminHandlers(store);

  route.onError((error: any, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    if (error instanceof SyntaxError || error?.code === "22P02") {
      return c.json({ error: "Invalid seat plan admin request" }, 400);
    }
    return c.json(
      { error: "The seat plan admin service could not complete this request" },
      500,
    );
  });

  route.use("/*", jwt(jwtAuthOptions()));

  route.post(
    "/preview",
    bodyLimit({ maxSize: MAX_REQUEST_BODY_BYTES }),
    handlers.previewSeatPlanImport,
  );
  route.post(
    "/save",
    bodyLimit({ maxSize: MAX_REQUEST_BODY_BYTES }),
    handlers.saveSeatPlanImport,
  );
  route.delete("/:contestId", handlers.deleteContestSeatPlan);

  return route;
}

const seatPlanAdminRoute = createSeatPlanAdminRoute();

export default seatPlanAdminRoute;
