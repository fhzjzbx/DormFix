import type { Request, Response } from "express";
import { getActor } from "../../types/auth";
import { requireRouteParam } from "../../utils/route-param";
import { getAttachmentFile, uploadRequestAttachment } from "./attachment.service";
import { parseUploadRequestAttachment } from "./attachment.schema";

export async function uploadRequestAttachmentController(request: Request, response: Response) {
  const actor = getActor(request);
  const requestId = requireRouteParam(request.params.requestId, "requestId");
  const input = parseUploadRequestAttachment(request.body);
  response.status(201).json({ attachment: await uploadRequestAttachment(actor, requestId, input) });
}

export async function attachmentFileController(request: Request, response: Response) {
  const actor = getActor(request);
  const attachmentId = requireRouteParam(request.params.id, "id");
  const { attachment, data } = await getAttachmentFile(actor, attachmentId);
  response.setHeader("Content-Type", attachment.mimeType);
  response.setHeader("Content-Length", String(data.length));
  response.setHeader(
    "Content-Disposition",
    `inline; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
  );
  response.send(data);
}
