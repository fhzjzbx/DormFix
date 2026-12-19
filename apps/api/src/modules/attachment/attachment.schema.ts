import { AttachmentKind } from "../../generated/prisma/client";
import { HttpError } from "../../utils/http-error";

export interface UploadRequestAttachmentInput {
  originalName: string;
  mimeType: string;
  base64Data: string;
  kind: AttachmentKind;
}

const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

export function parseUploadRequestAttachment(body: unknown): UploadRequestAttachmentInput {
  if (!body || typeof body !== "object")
    throw new HttpError(400, "INVALID_BODY", "Attachment body is required.");
  const value = body as Record<string, unknown>;
  const originalName = typeof value.originalName === "string" ? value.originalName.trim() : "";
  const mimeType = typeof value.mimeType === "string" ? value.mimeType.trim().toLowerCase() : "";
  const base64Data = typeof value.base64Data === "string" ? value.base64Data.trim() : "";
  if (value.kind !== AttachmentKind.REQUEST_EVIDENCE) {
    throw new HttpError(
      400,
      "INVALID_ATTACHMENT_KIND",
      "Student request uploads must use REQUEST_EVIDENCE.",
    );
  }
  const kind = AttachmentKind.REQUEST_EVIDENCE;
  if (!originalName || originalName.length > 180)
    throw new HttpError(400, "INVALID_FILE_NAME", "A valid attachment file name is required.");
  if (!allowedMimeTypes.has(mimeType))
    throw new HttpError(
      400,
      "UNSUPPORTED_ATTACHMENT_TYPE",
      "Only PNG, JPEG and WebP images are supported.",
    );
  if (!base64Data)
    throw new HttpError(400, "EMPTY_ATTACHMENT", "Attachment image data is required.");
  return { originalName, mimeType, base64Data, kind };
}
