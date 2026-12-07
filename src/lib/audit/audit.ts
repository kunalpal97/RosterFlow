import { prisma } from "@/lib/db/prisma";
import type { SessionUser } from "@/types";

interface AuditInput {
  actor: SessionUser;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog({
  actor,
  action,
  entityType,
  entityId,
  summary,
  metadata,
}: AuditInput) {
  return prisma.auditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action,
      entityType,
      entityId: entityId ?? null,
      summary,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
}
