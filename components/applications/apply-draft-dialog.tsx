"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  FileUp,
  Loader2,
  Mail,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NormalizedJob } from "@/lib/jobs/types";
import { mailtoUrl } from "@/lib/jobs/compose";

export interface ApplyDraft {
  id: string;
  subject: string;
  body: string;
  recipientEmail: string;
  providerLabel: string;
  cached: boolean;
  matchedEvidence: string[];
  cautions: string[];
  checklist: string[];
}

export interface DraftMessage {
  subject: string;
  body: string;
}

export const RESUME_REQUIRED_MESSAGE =
  "Upload your CV to make a professional draft message.";

function useEscape(active: boolean, onClose: () => void) {
  useEffect(() => {
    if (!active) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [active, onClose]);
}

/** Small focused pop-up shown when there is no CV to draft from. */
function ResumeRequiredPopup({
  onClose,
  onUploadResume,
}: {
  onClose: () => void;
  onUploadResume: () => void;
}) {
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus(), []);
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="resume-required-title"
      aria-describedby="resume-required-message"
      className="fixed inset-0 z-[60] grid place-items-center bg-background/80 p-4 backdrop-blur-sm motion-safe:animate-fade-in"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-elevated">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full border border-primary/30 bg-accent text-primary">
          <FileUp className="size-5" aria-hidden="true" />
        </div>
        <h2 id="resume-required-title" className="text-lg">
          CV required
        </h2>
        <p
          id="resume-required-message"
          className="mt-2 text-sm leading-6 text-muted-foreground"
        >
          {RESUME_REQUIRED_MESSAGE}
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <Button variant="secondary" onClick={onClose}>
            Not now
          </Button>
          <Button ref={primary} onClick={onUploadResume}>
            <FileUp />
            Upload CV
          </Button>
        </div>
      </section>
    </div>
  );
}

export function ApplyDraftDialog({
  job,
  draft,
  error,
  loading,
  resumeRequired,
  copied,
  marking,
  onClose,
  onCopy,
  onOpenGmail,
  onOpenApplyPage,
  onUploadResume,
  onMarkApplied,
}: {
  job: NormalizedJob | null;
  draft: ApplyDraft | null;
  error: string;
  loading: boolean;
  resumeRequired: boolean;
  copied: boolean;
  marking: boolean;
  onClose: () => void;
  onCopy: (message: DraftMessage) => void;
  onOpenGmail: (message: DraftMessage) => void;
  onOpenApplyPage: () => void;
  onUploadResume: () => void;
  onMarkApplied: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loadedDraftId, setLoadedDraftId] = useState<string | null>(null);
  // Seed the editable fields once per draft; edits then belong to the user.
  if (draft && draft.id !== loadedDraftId) {
    setLoadedDraftId(draft.id);
    setSubject(draft.subject);
    setBody(draft.body);
  }
  useEscape(Boolean(job) && !resumeRequired, onClose);

  if (!job) return null;
  if (resumeRequired && !loading)
    return (
      <ResumeRequiredPopup onClose={onClose} onUploadResume={onUploadResume} />
    );
  if (loading)
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Preparing your application draft"
        className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4 backdrop-blur-sm"
      >
        <section
          role="status"
          className="w-full max-w-sm rounded-xl border bg-card p-6 text-center shadow-elevated"
        >
          <Loader2 className="mx-auto size-6 animate-spin text-primary motion-reduce:animate-none" />
          <p className="mt-4 text-sm font-semibold">Writing your draft</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {job.title} at {job.company}
          </p>
          <Button variant="ghost" size="sm" className="mt-4" onClick={onClose}>
            Cancel
          </Button>
        </section>
      </div>
    );

  const message = { subject, body };
  const applyPage = job.applyUrl ?? job.sourceUrl;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-draft-title"
      className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4 backdrop-blur-sm"
    >
      <section className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-card shadow-elevated">
        <header className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Application draft
            </p>
            <h2 id="apply-draft-title" className="truncate text-lg leading-6">
              {job.title}
            </h2>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {job.company}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close draft"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div
              role="alert"
              className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm leading-6 text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {error}
            </div>
          )}

          {draft && (
            <div className="space-y-5">
              <div className="grid gap-3 text-sm">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold">To</span>
                  <input
                    readOnly
                    value={
                      draft.recipientEmail ||
                      "No email listed: apply on the job page"
                    }
                    className="h-10 w-full rounded-md border bg-background px-3 text-muted-foreground"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold">
                    Subject
                  </span>
                  <input
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                    maxLength={200}
                    className="h-10 w-full rounded-md border bg-background px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                    Message
                    <span className="font-normal text-muted-foreground">
                      Editable. Review before sending.
                    </span>
                  </span>
                  <textarea
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    rows={12}
                    maxLength={6000}
                    className="w-full resize-y rounded-md border bg-background p-3 text-sm leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
              </div>

              <div className="grid gap-3 rounded-md border bg-background p-4 text-xs leading-5 text-muted-foreground sm:grid-cols-3">
                <div>
                  <p className="mb-2 font-semibold text-foreground">Evidence</p>
                  <ul className="list-disc space-y-1 pl-4">
                    {draft.matchedEvidence.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="mb-2 font-semibold text-destructive">Cautions</p>
                  <ul className="list-disc space-y-1 pl-4">
                    {draft.cautions.length ? (
                      draft.cautions.map((item) => <li key={item}>{item}</li>)
                    ) : (
                      <li>No unsupported claims were added.</li>
                    )}
                  </ul>
                </div>
                <div>
                  <p className="mb-2 font-semibold text-foreground">
                    Before sending
                  </p>
                  <ul className="list-disc space-y-1 pl-4">
                    {draft.checklist.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="text-[11px] leading-5 text-muted-foreground">
                {draft.cached ? "Saved draft" : "New draft"} · Written by{" "}
                {draft.providerLabel}
              </p>
            </div>
          )}
        </div>

        {draft && (
          <footer className="flex flex-wrap items-center gap-2 border-t bg-card px-5 py-4 sm:px-6">
            {draft.recipientEmail ? (
              <Button onClick={() => onOpenGmail(message)}>
                <Mail />
                Open in Gmail
              </Button>
            ) : (
              applyPage && (
                <Button onClick={onOpenApplyPage}>
                  <ExternalLink />
                  Open Apply Page
                </Button>
              )
            )}
            <Button variant="secondary" onClick={() => onCopy(message)}>
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy Message"}
            </Button>
            <Button
              variant="secondary"
              onClick={onMarkApplied}
              disabled={marking}
            >
              <Check />
              {marking ? "Updating..." : "Mark Applied"}
            </Button>
            {draft.recipientEmail ? (
              <a
                href={mailtoUrl({ to: draft.recipientEmail, ...message })}
                className="ml-auto text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                Use another mail app
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onOpenGmail(message)}
                className="ml-auto text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                Open in Gmail without a recipient
              </button>
            )}
          </footer>
        )}
      </section>
    </div>
  );
}
