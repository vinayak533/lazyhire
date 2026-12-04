import "server-only";
import { randomUUID } from "node:crypto";
import type { Database } from "@/lib/db/connection";
import { execute, queryAll, queryOne } from "@/lib/db/raw";
import type { AuthSession } from "@/lib/auth/service";
import { decryptJson, decryptText, encryptJson, encryptText } from "@/lib/security/crypto";
import { defaultPreferences, type TutorAnswer, type TutorPreferences, type TutorTurn } from "./types";

export type TutorDb = Database;
export class TutorError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Conversation = { id: string; expires_at: number };
type TurnRow = {
  id: string; question_ciphertext: string; answer_ciphertext: string;
  created_at: number; feedback: TutorTurn["feedback"];
};
const ttl = 45 * 60_000;

/**
 * Version 1 rows were written while AI fallback was forced on, so their
 * allow_ai = 1 records no choice the person made. Only a value saved under the
 * current policy counts as consent.
 */
const AI_CONSENT_POLICY_VERSION = 2;
export async function getPreferences(db: TutorDb, userId: string): Promise<TutorPreferences> {
  const row = await queryOne<{use_profile: number; allow_ai: number; policy_version: number}>(db, "SELECT use_profile, allow_ai, policy_version FROM career_tutor_preferences WHERE user_id = ?", userId);
  if (!row) return defaultPreferences;
  return {useProfile: Boolean(row.use_profile), allowAi: row.policy_version >= AI_CONSENT_POLICY_VERSION && row.allow_ai === 1};
}
export async function savePreferences(db: TutorDb, userId: string, preferences: TutorPreferences) {
  await execute(db, "INSERT INTO career_tutor_preferences(user_id, use_profile, allow_ai, policy_version, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET use_profile = excluded.use_profile, allow_ai = excluded.allow_ai, policy_version = excluded.policy_version, updated_at = excluded.updated_at",
    userId, Number(preferences.useProfile), Number(preferences.allowAi), AI_CONSENT_POLICY_VERSION, Date.now());
  return preferences;
}
export async function conversation(db: TutorDb, session: AuthSession, id?: string): Promise<Conversation> {
  // Purge expired content, including telemetry, on use. The maintenance command does the same when idle.
  // Turns are deleted explicitly as well as by the foreign-key cascade, so the purge
  // does not depend on the connection's foreign_keys setting.
  const now = Date.now();
  await db.$client.batch([
    {sql: "DELETE FROM career_tutor_turns WHERE conversation_id IN (SELECT id FROM career_tutor_conversations WHERE expires_at < ?)", args: [now]},
    {sql: "DELETE FROM career_tutor_conversations WHERE expires_at < ?", args: [now]},
  ], "write");
  if (id) {
    const row = await queryOne<Conversation>(db, "SELECT id, expires_at FROM career_tutor_conversations WHERE id = ? AND user_id = ? AND session_key = ? AND expires_at > ?",
      id, session.userId, session.tokenHash, Date.now());
    if (!row) throw new TutorError(404, "This conversation has ended. Start a new chat.");
    return {id: row.id, expires_at: row.expires_at};
  }
  const count = await queryOne<{n: number}>(db, "SELECT count(*) AS n FROM career_tutor_conversations WHERE user_id = ?", session.userId);
  if ((count?.n ?? 0) >= 12) throw new TutorError(429, "Close an existing chat before starting another.");
  const row = {id: randomUUID(), expires_at: Math.min(Date.now() + ttl, session.expiresAt.getTime())};
  await execute(db, "INSERT INTO career_tutor_conversations(id, user_id, session_key, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    row.id, session.userId, session.tokenHash, Date.now(), row.expires_at);
  return row;
}
function decode(row: TurnRow): TutorTurn {
  return { id: row.id, question: decryptText(row.question_ciphertext), answer: decryptJson<TutorAnswer>(row.answer_ciphertext), createdAt: new Date(row.created_at).toISOString(), feedback: row.feedback };
}
export async function history(db: TutorDb, session: AuthSession, id: string): Promise<TutorTurn[]> {
  await conversation(db, session, id);
  const rows = await queryAll<TurnRow>(db, "SELECT * FROM career_tutor_turns WHERE conversation_id = ? AND user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50", id, session.userId);
  return [...rows].reverse().map(decode);
}
export async function existingTurn(db: TutorDb, userId: string, conversationId: string, id: string) {
  const row = await queryOne<TurnRow>(db, "SELECT * FROM career_tutor_turns WHERE id = ? AND user_id = ? AND conversation_id = ?", id, userId, conversationId);
  return row ? decode(row) : null;
}
export async function acquireConversation(db: TutorDb, session: AuthSession, id: string) {
  const changes = await execute(db, "UPDATE career_tutor_conversations SET busy_until = ?, expires_at = ? WHERE id = ? AND user_id = ? AND session_key = ? AND busy_until < ? AND expires_at > ?",
    Date.now() + 90_000, Math.min(Date.now() + ttl, session.expiresAt.getTime()), id, session.userId, session.tokenHash, Date.now(), Date.now());
  if (!changes) throw new TutorError(409, "Your previous answer is still being prepared. Please wait.");
}
export async function releaseConversation(db: TutorDb, userId: string, id: string) {
  await execute(db, "UPDATE career_tutor_conversations SET busy_until = 0 WHERE id = ? AND user_id = ?", id, userId);
}
export async function saveTurn(db: TutorDb, session: AuthSession, conversationId: string, id: string, question: string, answer: TutorAnswer, latency: number): Promise<TutorTurn> {
  await conversation(db, session, conversationId);
  const createdAt = Date.now();
  await execute(db, "INSERT INTO career_tutor_turns(id, conversation_id, user_id, question_ciphertext, answer_ciphertext, origin, entry_ids, confidence, source_ids, latency_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    id, conversationId, session.userId, encryptText(question), encryptJson(answer), answer.origin, JSON.stringify(answer.entryIds), answer.confidence, JSON.stringify(answer.sources.map(s => s.id)), latency, createdAt);
  return {id, question, answer, createdAt: new Date(createdAt).toISOString(), feedback: null};
}
export async function feedback(db: TutorDb, session: AuthSession, conversationId: string, id: string, value: TutorTurn["feedback"]) {
  await conversation(db, session, conversationId);
  const changed = await execute(db, "UPDATE career_tutor_turns SET feedback = ? WHERE id = ? AND user_id = ? AND conversation_id = ?", value, id, session.userId, conversationId);
  if (!changed) throw new TutorError(404, "This answer is no longer available.");
}
export async function deleteConversation(db: TutorDb, session: AuthSession, id: string) {
  await conversation(db, session, id);
  await db.$client.batch([
    {sql: "DELETE FROM career_tutor_turns WHERE conversation_id = ? AND user_id = ?", args: [id, session.userId]},
    {sql: "DELETE FROM career_tutor_conversations WHERE id = ? AND user_id = ? AND session_key = ?", args: [id, session.userId, session.tokenHash]},
  ], "write");
}
export async function deleteTutorData(db: TutorDb, userId: string) {
  await db.$client.batch([
    {sql: "DELETE FROM career_tutor_turns WHERE user_id = ?", args: [userId]},
    {sql: "DELETE FROM career_tutor_conversations WHERE user_id = ?", args: [userId]},
    {sql: "DELETE FROM career_tutor_preferences WHERE user_id = ?", args: [userId]},
  ], "write");
}
export async function exportTutorData(db: TutorDb, userId: string) {
  const rows = await queryAll<TurnRow>(db, "SELECT * FROM career_tutor_turns WHERE user_id = ? ORDER BY created_at", userId);
  return { preferences: await getPreferences(db, userId), turns: rows.map(decode) };
}
