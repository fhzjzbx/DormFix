import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { AssignmentStatus, UserRole } from "../../generated/prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/database";
import type { RequestActor } from "../../types/auth";
import { HttpError } from "../../utils/http-error";
import { findActiveOccupancy } from "../maintenance-request/maintenance-request.repository";
import type { UploadRequestAttachmentInput } from "./attachment.schema";

const extensionByMime: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

function publicAttachment(attachment: {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: string;
  createdAt: Date;
}) {
  return { ...attachment, url: `/api/attachments/${attachment.id}` };
}

async function assertRequestAccess(actor: RequestActor, requestId: string) {
  const request = await prisma.maintenanceRequest.findUnique({
    where: { id: requestId },
    include: {
      room: { include: { floor: true } },
      publicArea: true,
      workOrderLinks: {
        where: { active: true },
        include: { workOrder: { include: { assignments: { include: { workerProfile: true } } } } },
      },
    },
  });
  if (!request)
    throw new HttpError(404, "REQUEST_NOT_FOUND", "The maintenance request does not exist.");
  if (actor.role === UserRole.HOUSING_ADMIN || actor.role === UserRole.SYSTEM_ADMIN) return request;
  if (actor.role === UserRole.STUDENT) {
    if (request.requesterId !== actor.id)
      throw new HttpError(
        404,
        "REQUEST_NOT_FOUND",
        "The maintenance request is unavailable for this user.",
      );
    const occupancy = await findActiveOccupancy(actor.id);
    if (!occupancy)
      throw new HttpError(
        403,
        "OCCUPANCY_REQUIRED",
        "An active occupancy is required to access request evidence.",
      );
    const authorized = request.roomId
      ? request.roomId === occupancy.roomId
      : request.publicArea?.dormitoryId === occupancy.room.floor.dormitoryId;
    if (!authorized)
      throw new HttpError(
        403,
        "REQUEST_ACCESS_EXPIRED",
        "This request belongs to a previous accommodation context.",
      );
    return request;
  }
  if (actor.role === UserRole.MAINTENANCE_WORKER) {
    const assigned = request.workOrderLinks.some((link) =>
      link.workOrder.assignments.some(
        (assignment) =>
          assignment.workerProfile.userId === actor.id &&
          (assignment.status === AssignmentStatus.ACTIVE ||
            assignment.status === AssignmentStatus.COMPLETED),
      ),
    );
    if (!assigned)
      throw new HttpError(
        403,
        "REQUEST_ATTACHMENT_FORBIDDEN",
        "This worker is not assigned to the related repair task.",
      );
    return request;
  }
  throw new HttpError(403, "ATTACHMENT_FORBIDDEN", "Attachment access is not permitted.");
}

export async function uploadRequestAttachment(
  actor: RequestActor,
  requestId: string,
  input: UploadRequestAttachmentInput,
) {
  if (actor.role !== UserRole.STUDENT)
    throw new HttpError(
      403,
      "ROLE_FORBIDDEN",
      "Only students may upload request evidence through this endpoint.",
    );
  const request = await assertRequestAccess(actor, requestId);
  const count = await prisma.attachment.count({ where: { maintenanceRequestId: requestId } });
  if (count >= 5)
    throw new HttpError(
      409,
      "ATTACHMENT_LIMIT",
      "A maintenance request may contain at most five evidence images.",
    );
  let buffer: Buffer;
  try {
    buffer = Buffer.from(input.base64Data, "base64");
  } catch {
    throw new HttpError(400, "INVALID_BASE64", "Attachment data is not valid Base64.");
  }
  if (!buffer.length)
    throw new HttpError(400, "EMPTY_ATTACHMENT", "Attachment image data is empty.");
  if (buffer.length > env.attachmentMaxBytes)
    throw new HttpError(
      413,
      "ATTACHMENT_TOO_LARGE",
      `Attachment exceeds the ${env.attachmentMaxBytes} byte limit.`,
    );
  const extension =
    extensionByMime[input.mimeType] ?? (extname(input.originalName).toLowerCase() || ".bin");
  const storageKey = join("requests", requestId, `${randomUUID()}${extension}`).replaceAll(
    "\\",
    "/",
  );
  const absolutePath = join(env.attachmentStorageDir, storageKey);
  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, buffer, { flag: "wx" });
  const attachment = await prisma
    .$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "MaintenanceRequest" WHERE id=${requestId} FOR UPDATE`;
      if ((await tx.attachment.count({ where: { maintenanceRequestId: requestId } })) >= 5)
        throw new HttpError(409, "ATTACHMENT_LIMIT", "最多上传五张图片。");
      const created = await tx.attachment.create({
        data: {
          uploadedById: actor.id,
          maintenanceRequestId: request.id,
          kind: input.kind,
          originalName: input.originalName,
          storageKey,
          mimeType: input.mimeType,
          sizeBytes: buffer.length,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: actor.id,
          action: "REQUEST_ATTACHMENT_UPLOADED",
          entityType: "Attachment",
          entityId: created.id,
          metadata: { requestId, mimeType: input.mimeType, sizeBytes: buffer.length },
        },
      });
      return created;
    })
    .catch(async (error) => {
      await unlink(absolutePath).catch(() => undefined);
      throw error;
    });
  return publicAttachment(attachment);
}

export async function getAttachmentFile(actor: RequestActor, attachmentId: string) {
  const attachment = await prisma.attachment.findUnique({ where: { id: attachmentId } });
  if (!attachment) throw new HttpError(404, "ATTACHMENT_NOT_FOUND", "Attachment does not exist.");
  if (attachment.maintenanceRequestId)
    await assertRequestAccess(actor, attachment.maintenanceRequestId);
  else if (actor.role !== UserRole.HOUSING_ADMIN && actor.role !== UserRole.SYSTEM_ADMIN)
    throw new HttpError(
      403,
      "ATTACHMENT_FORBIDDEN",
      "This attachment is not available to the current role.",
    );
  const absolutePath = join(env.attachmentStorageDir, attachment.storageKey);
  let data: Buffer;
  try {
    data = await readFile(absolutePath);
  } catch {
    throw new HttpError(
      404,
      "ATTACHMENT_FILE_MISSING",
      "Attachment metadata exists but the stored file is missing.",
    );
  }
  return { attachment, data };
}
