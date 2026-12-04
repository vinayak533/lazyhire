import { getDb } from "@/lib/db";
import {
  authenticatorKey,
  generateTotpSecret,
  otpauthUri,
  requireSession,
  totp,
  verifyCsrf,
} from "@/lib/auth/service";
import { forbidden, jsonResponse, authError } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await requireSession(getDb(), request);
    verifyCsrf(request, session);
    if (session.mfaEnabled)
      return jsonResponse(
        { error: { code: "MFA_ALREADY_ENABLED", message: "Two-step verification is already on." } },
        { status: 409 },
      );
    const secret = generateTotpSecret();
    return jsonResponse({
      secret,
      // Base32 form for authenticator apps; see authenticatorKey().
      manualKey: authenticatorKey(secret),
      otpauthUri: otpauthUri(secret, session.email),
      ...(process.env.NODE_ENV !== "production"
        ? { currentCode: totp(secret, Math.floor(Date.now() / 30_000)) }
        : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "AUTH_REQUIRED") return authError();
    return forbidden("Refresh the page and try again.");
  }
}
