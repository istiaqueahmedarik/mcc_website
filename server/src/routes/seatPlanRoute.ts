import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import {
  getActiveSeatPlanSummaries,
  getContestSeatPlan,
  getSeatPlanTemplates,
} from "../controllers/seatPlanController";

const route = new Hono();

route.onError((error: any, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  if (error instanceof SyntaxError || error?.code === "22P02") {
    return c.json({ error: "Invalid seat plan request" }, 400);
  }
  return c.json({ error: "The seat plan service could not complete this request" }, 500);
});

route.get("/templates", getSeatPlanTemplates);
route.get("/active-summary", getActiveSeatPlanSummaries);
route.get("/contest/:contestId", getContestSeatPlan);

export default route;
