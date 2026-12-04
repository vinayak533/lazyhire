import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  applicationDraftSchema,
  applyDraftPrompt,
  normalizeToSchema,
  providerJsonSchema,
  PROMPT_VERSION,
  type ApplicationDraft,
} from "@/lib/ai/prompts";
import {
  aiJsonDetailed,
  circuit,
  hasAiProvider,
} from "@/lib/ai/groq-client";
import { plainText } from "@/lib/text/plain";
import type { openDatabase } from "@/lib/db/connection";
import { applicationDrafts } from "@/lib/db/schema";
import type { NormalizedJob } from "@/lib/jobs/types";
import {
  decryptJson,
  decryptText,
  encryptJson,
  encryptText,
  keyedHash,
} from "@/lib/security/crypto";
import type { ReadableCvUpload } from "@/lib/cv/store";

type Database = ReturnType<typeof openDatabase>["db"];

export const APPLY_DRAFT_PROMPT_VERSION = `${PROMPT_VERSION}:apply-draft-v2`;
const LOCAL_TEMPLATE = "Local template";

export const draftStatusSchema = z.enum([
  "draft",
  "opened",
  "copied",
  "sent",
]);
export type DraftStatus = z.infer<typeof draftStatusSchema>;

export interface StoredApplicationDraft extends ApplicationDraft {
  id: string;
  applicationId: string;
  jobId: string;
  cvUploadId: string;
  recipientEmail: string;
  status: DraftStatus;
  providerLabel: string;
  cached: boolean;
  createdAt: string;
  updatedAt: string;
}

function firstLine(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length >= 2 && !/@/.test(line))
    ?.slice(0, 80);
}

function contactLines(cvText: string) {
  const email = cvText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  const phone = cvText.match(
    /(?:\+?\d[\d\s().-]{7,}\d)/,
  )?.[0]?.trim();
  return [email, phone].filter(Boolean).join(" | ");
}

/** Title words that describe a role's shape, not a skill the CV can evidence. */
const GENERIC_TITLE_WORDS = new Set([
  "developer", "engineer", "experience", "years", "year", "senior", "junior",
  "intern", "internship", "lead", "manager", "executive", "associate", "trainee",
  "fresher", "remote", "hybrid", "onsite", "full", "time", "part", "contract",
  "position", "role", "opening", "hiring", "urgent", "required", "specialist",
  "with", "and", "for", "the",
]);

function matchedTerms(cvText: string, job: NormalizedJob) {
  const cv = cvText.toLowerCase();
  const titleTerms = job.title
    .split(/[^A-Za-z0-9+#.]+/)
    .filter(
      (term) => term.length > 2 && !GENERIC_TITLE_WORDS.has(term.toLowerCase()),
    );
  const seen = new Set<string>();
  return [...job.skills, ...titleTerms]
    .filter((term) => {
      const key = term.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return new RegExp(
        `(^|[^a-z0-9])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`,
      ).test(cv);
    })
    .slice(0, 5);
}

function humanList(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export function fallbackApplicationDraft(
  cvText: string,
  job: NormalizedJob,
): ApplicationDraft {
  const name = firstLine(cvText) ?? "Candidate";
  const contacts = contactLines(cvText);
  const matches = matchedTerms(cvText, job);
  const evidence = matches.length
    ? `My CV shows hands-on work with ${humanList(matches)}, which matches what this role asks for.`
    : "My CV covers experience relevant to this opening, and I would welcome the chance to discuss the fit in more detail.";
  const body = [
    `Dear Hiring Team at ${job.company},`,
    "",
    `I am applying for the ${job.title} role at ${job.company}. ${evidence}`,
    "",
    "I have attached my CV for your review and would be glad to talk through my recent work in a short call.",
    "",
    "Thank you for your time and consideration.",
    "",
    `Kind regards,`,
    name,
    contacts,
  ]
    .filter((line, index, lines) => line || lines[index - 1] !== "")
    .join("\n")
    .trim();

  return {
    subject: `Application for ${job.title} - ${name}`,
    body,
    matchedEvidence: matches.length
      ? matches.map((term) => `CV mentions ${term}.`)
      : ["Draft uses only broad resume-backed positioning."],
    cautions: job.skills
      .filter((skill) => !matches.includes(skill))
      .slice(0, 4)
      .map((skill) => `${skill} was requested by the job but not found in the CV text.`),
    checklist: [
      "Attach the correct resume before sending.",
      "Confirm the recipient and company name.",
      "Review the message for accuracy.",
    ],
  };
}

function parseStoredDraft(
  row: typeof applicationDrafts.$inferSelect,
  cached: boolean,
): StoredApplicationDraft | null {
  try {
    const extra = decryptJson<{
      job: NormalizedJob;
      matchedEvidence: string[];
      cautions: string[];
      checklist: string[];
    }>(row.jobSnapshot);
    const draft = applicationDraftSchema.parse({
      subject: decryptText(row.subjectCiphertext),
      body: decryptText(row.bodyCiphertext),
      matchedEvidence: extra.matchedEvidence,
      cautions: extra.cautions,
      checklist: extra.checklist,
    });
    return {
      id: row.id,
      applicationId: row.applicationId,
      jobId: extra.job.id,
      cvUploadId: row.cvUploadId,
      recipientEmail: decryptText(row.recipientEmailCiphertext),
      status: draftStatusSchema.parse(row.status),
      providerLabel: row.providerLabel,
      cached,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      ...draft,
    };
  } catch {
    return null;
  }
}

export async function generateApplicationDraft({
  db,
  userId,
  job,
  cv,
}: {
  db: Database;
  userId: string;
  job: NormalizedJob;
  cv: ReadableCvUpload;
}): Promise<StoredApplicationDraft> {
  const applicationId = keyedHash(`${userId}:${job.id}`);
  const cached = db
    .select()
    .from(applicationDrafts)
    .where(
      and(
        eq(applicationDrafts.userId, userId),
        eq(applicationDrafts.jobId, job.id),
        eq(applicationDrafts.cvUploadId, cv.id),
      ),
    )
    .orderBy(desc(applicationDrafts.updatedAt))
    .get();
  // A template draft only means the AI was unavailable last time; try the AI
  // again rather than pinning the user to the fallback for this job forever.
  const canRetryAi = hasAiProvider() && cached?.providerLabel === LOCAL_TEMPLATE;
  if (cached && !canRetryAi) {
    const parsed = parseStoredDraft(cached, true);
    if (parsed) return parsed;
  }

  let draft = fallbackApplicationDraft(cv.text, job);
  let providerLabel = LOCAL_TEMPLATE;
  if (hasAiProvider() && circuit.enter()) {
    try {
      const result = await aiJsonDetailed(
          {
            messages: [
              { role: "system", content: applyDraftPrompt },
              {
                role: "user",
                content: JSON.stringify({
                  cv: cv.text.slice(0, 20_000),
                  job: {
                    title: job.title,
                    company: job.company,
                    location: job.location,
                    description: job.description.slice(0, 12_000),
                    skills: job.skills,
                    recipientEmail: job.applicationEmail,
                  },
                }),
              },
            ],
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "application_draft",
                strict: true,
                schema: providerJsonSchema(applicationDraftSchema),
              },
            },
          },
          fetch,
          { timeoutMs: 30_000 },
        );
      const generated = normalizeToSchema(applicationDraftSchema, result.data);
      draft = {
        ...generated,
        subject: plainText(generated.subject),
        body: plainText(generated.body),
      };
      providerLabel = result.providerLabel;
      circuit.success();
    } catch {
      circuit.failure();
    }
  }

  if (cached && canRetryAi) {
    if (providerLabel === LOCAL_TEMPLATE) {
      // Still no AI: reuse the stored template instead of piling up copies.
      const parsed = parseStoredDraft(cached, true);
      if (parsed) return parsed;
    }
    db.delete(applicationDrafts).where(eq(applicationDrafts.id, cached.id)).run();
  }

  const now = new Date();
  const id = randomUUID();
  db.insert(applicationDrafts)
    .values({
      id,
      userId,
      applicationId,
      jobId: job.id,
      cvUploadId: cv.id,
      jobSnapshot: encryptJson({
        job,
        matchedEvidence: draft.matchedEvidence,
        cautions: draft.cautions,
        checklist: draft.checklist,
      }),
      recipientEmailCiphertext: encryptText(job.applicationEmail ?? ""),
      subjectCiphertext: encryptText(draft.subject),
      bodyCiphertext: encryptText(draft.body),
      status: "draft",
      providerLabel,
      promptVersion: APPLY_DRAFT_PROMPT_VERSION,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return {
    id,
    applicationId,
    jobId: job.id,
    cvUploadId: cv.id,
    recipientEmail: job.applicationEmail ?? "",
    status: "draft",
    providerLabel,
    cached: false,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...draft,
  };
}
