import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import {
  attachmentFileController,
  uploadRequestAttachmentController,
} from "./attachment.controller";

export const attachmentRouter = Router();
attachmentRouter.use(authMiddleware);
attachmentRouter.post("/request/:requestId", uploadRequestAttachmentController);
attachmentRouter.get("/:id", attachmentFileController);
