import { Hono } from "hono";
import { jwt } from "hono/jwt";
import { jwtAuthOptions } from "../utils/jwtAuthOptions";
import { getOwnJudgeHandleChanges, judgeHandleController } from "../controllers/judgeHandleController";
import {
  getSchedulesDash,
  getClassroomSettings,
  getVjudgeId,
  loginToVJudgeRoute,
  searchUsers,
  setBasicProfile,
  setMistId,
  setMistIdCard,
  setProfilePic,
  setTrainerProfile,
  setTshirtSize,
  updateClassroomSettings,
} from "../controllers/userController";

const route = new Hono();

route.use(
  "/*",
  jwt(jwtAuthOptions()),
);

route.get("/get_vjudge_id", getVjudgeId);
route.get("/get_shchedules_dash", getSchedulesDash);
route.get("/classroom-settings", getClassroomSettings);
route.post("/classroom-settings", updateClassroomSettings);
route.post("/vjudge_login", loginToVJudgeRoute);
route.get("/judge-handle-changes", getOwnJudgeHandleChanges);
for (const provider of ["cf", "vjudge"] as const) {
  const { submit, pending, review } = judgeHandleController(provider);
  route.post(`/${provider}/set`, submit);
  route.get(`/${provider}/pending`, pending);
  route.post(`/${provider}/verify`, review);
}
route.post("/tshirt/set", setTshirtSize);
route.post("/basic/set", setBasicProfile);
route.post("/profile-pic/set", setProfilePic);
route.post("/mist-id-card/set", setMistIdCard);
route.post("/mist-id/set", setMistId);
route.get("/search", searchUsers);
route.post("/trainer-profile/set", setTrainerProfile);

export default route;
