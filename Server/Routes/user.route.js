import express from "express";
import { isAuth } from "../Middleware/isAuth.js";
import {
  getCurrentUser,
  getLeads,
  saveAssistant,
  syncKnowledge,
} from "../Controllers/user.controller.js";

const userRouter = express.Router();

userRouter.get("/current-user", isAuth, getCurrentUser);
userRouter.post("/save-assistant", isAuth, saveAssistant);
userRouter.post("/sync-knowledge", isAuth, syncKnowledge);
userRouter.get("/leads", isAuth, getLeads);

export default userRouter;
