import { eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth/service";
import { loadCareerBrief, listApplications } from "@/lib/career/store";
import { getDb } from "@/lib/db";
import { auditLogs, cvUploads, users } from "@/lib/db/schema";
import { decryptJson } from "@/lib/security/crypto";
import { audit } from "@/lib/security/audit";
import { authError, jsonResponse } from "@/lib/security/http";
import { exportTutorData } from "@/lib/career-tutor/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const db = getDb();
  try {
    const session = await requireSession(db, request);
    const user = await db.select().from(users).where(eq(users.id, session.userId)).get();
    const cvs = (
      await db
      .select({
        id: cvUploads.id,
        filename: cvUploads.filename,
        mimeType: cvUploads.mimeType,
        fileSha256: cvUploads.fileSha256,
        scanStatus: cvUploads.scanStatus,
        createdAt: cvUploads.createdAt,
      })
      .from(cvUploads)
      .where(eq(cvUploads.userId, session.userId))
      .all()
    ).map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
    const logs = (
      await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, session.userId))
      .all()
    ).map((row) => ({
        action: row.action,
        metadata: JSON.parse(row.metadataJson),
        createdAt: row.createdAt.toISOString(),
      }));
    await audit(db, request, "account.exported", session.userId, {});
    return jsonResponse({
      account: user
        ? {
            id: user.id,
            email: session.email,
            emailVerified: Boolean(user.emailVerifiedAt),
            mfaEnabled: user.mfaEnabled === 1,
            privacy: decryptJson(user.privacyJson),
          }
        : null,
      careerBrief: await loadCareerBrief(db, session.userId),
      careerTutor: await exportTutorData(db, session.userId),
      applications: await listApplications(db, session.userId),
      cvUploads: cvs,
      auditLogs: logs,
    });
  } catch {
    return authError();
  }
}
