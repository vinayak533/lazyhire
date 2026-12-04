"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Download,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { clearSensitiveClientState, secureFetch } from "@/lib/client-security";

interface MfaSetup {
  secret: string;
  manualKey: string;
  otpauthUri: string;
}

function groupKey(key: string) {
  return key.match(/.{1,4}/g)?.join(" ") ?? key;
}

function SectionCard({
  icon,
  title,
  description,
  aside,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg border bg-background text-primary [&_svg]:size-5">
          {icon}
        </div>
        {aside}
      </div>
      <h2 className="mt-4 text-lg">{title}</h2>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
        {description}
      </p>
      {children && <div className="mt-5 flex-1">{children}</div>}
    </Card>
  );
}

export function AccountWorkspace() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [mfaEnabled, setMfaEnabled] = useState<boolean | null>(null);
  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaError, setMfaError] = useState("");
  const [keyCopied, setKeyCopied] = useState(false);
  const [message, setMessage] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (!active) return;
        setEmail(body?.user?.email ?? "");
        setMfaEnabled(Boolean(body?.user?.mfaEnabled));
      })
      .catch(() => {
        if (active) setEmail("");
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleExpiredSession(response: Response) {
    if (response.status !== 401) return false;
    await clearSensitiveClientState();
    setMessage("Please sign in again.");
    router.replace("/login");
    router.refresh();
    return true;
  }

  async function startMfaSetup() {
    setBusyAction("mfa-setup");
    setMfaError("");
    try {
      const response = await secureFetch("/api/auth/mfa/setup", {
        method: "POST",
      });
      if (await handleExpiredSession(response)) return;
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          body.error?.message ?? "Two-step verification could not start.",
        );
      setMfaSetup({
        secret: body.secret,
        manualKey: body.manualKey,
        otpauthUri: body.otpauthUri,
      });
      setMfaCode("");
    } catch (error) {
      setMfaError(
        error instanceof Error
          ? error.message
          : "Two-step verification could not start.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function confirmMfa(event: React.FormEvent) {
    event.preventDefault();
    if (!mfaSetup) return;
    setBusyAction("mfa-enable");
    setMfaError("");
    try {
      const response = await secureFetch("/api/auth/mfa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: mfaSetup.secret,
          code: mfaCode.replace(/\s/g, ""),
        }),
      });
      if (await handleExpiredSession(response)) return;
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          body.error?.message ?? "That code did not match. Try the newest one.",
        );
      setMfaEnabled(true);
      setMfaSetup(null);
      setMessage("Two-step verification is on. You will need a code at sign-in.");
    } catch (error) {
      setMfaError(
        error instanceof Error
          ? error.message
          : "That code did not match. Try the newest one.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function copyKey() {
    if (!mfaSetup) return;
    try {
      await navigator.clipboard.writeText(mfaSetup.manualKey);
      setKeyCopied(true);
      window.setTimeout(() => setKeyCopied(false), 1600);
    } catch {
      /* The key stays visible for manual entry. */
    }
  }

  async function exportData() {
    setBusyAction("export");
    setMessage("");
    try {
      const response = await secureFetch("/api/account/export");
      if (await handleExpiredSession(response)) return;
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error?.message ?? "Your export could not be prepared.");
      const blob = new Blob([JSON.stringify(body, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "lazyhire-data-export.json";
      link.click();
      URL.revokeObjectURL(url);
      setMessage("Your export was prepared in this browser.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Your export could not be prepared.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function revokeAll() {
    setBusyAction("revoke-all");
    setMessage("");
    try {
      await secureFetch("/api/auth/sessions/revoke-all", { method: "POST" });
    } catch {
      /* Local cleanup still gives the user a clean session boundary. */
    } finally {
      await clearSensitiveClientState();
      router.replace("/login");
      router.refresh();
      setBusyAction(null);
    }
  }

  async function deleteAccount() {
    setBusyAction("delete");
    setMessage("");
    try {
      const response = await secureFetch("/api/account/delete", {
        method: "DELETE",
      });
      if (await handleExpiredSession(response)) return;
      if (response.ok) {
        await clearSensitiveClientState();
        router.replace("/signup");
        router.refresh();
      } else setMessage("Account deletion could not be completed.");
    } catch {
      setMessage("Account deletion could not be completed.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl motion-safe:animate-fade-in">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b pb-7">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Account
            </p>
            <h1 className="text-3xl leading-tight sm:text-[40px]">
              Security and privacy
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Signed in as{" "}
              <span className="font-semibold text-foreground">
                {email || "your account"}
              </span>
            </p>
          </div>
          <Badge variant="secondary">
            <EyeOff />
            Private by default
          </Badge>
        </header>

        <div className="grid gap-5 md:grid-cols-2">
          <SectionCard
            icon={<KeyRound />}
            title="Two-step verification"
            description="Ask for a 6-digit code from an authenticator app every time you sign in, so a leaked password alone cannot open your account."
            aside={
              mfaEnabled === null ? null : mfaEnabled ? (
                <Badge variant="success">
                  <Check />
                  On
                </Badge>
              ) : (
                <Badge variant="outline">Off</Badge>
              )
            }
          >
            {mfaEnabled ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="size-4 text-success" />
                Codes are required at every sign-in.
              </p>
            ) : mfaSetup ? (
              <form onSubmit={confirmMfa} className="space-y-4">
                <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
                  <li>
                    Open Google Authenticator, Microsoft Authenticator or 1Password
                    and add an account using this setup key, or{" "}
                    <a
                      href={mfaSetup.otpauthUri}
                      className="font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      open it in your authenticator
                    </a>
                    .
                  </li>
                  <li>Enter the 6-digit code the app shows.</li>
                </ol>
                <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2">
                  <code className="min-w-0 flex-1 break-all font-mono text-xs tracking-wider text-foreground">
                    {groupKey(mfaSetup.manualKey)}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void copyKey()}
                    aria-label="Copy setup key"
                  >
                    {keyCopied ? <Check /> : <Copy />}
                  </Button>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-40 flex-1">
                    <span className="mb-1.5 block text-xs font-semibold">
                      Verification code
                    </span>
                    <Input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9 ]{6,7}"
                      maxLength={7}
                      value={mfaCode}
                      onChange={(event) => setMfaCode(event.target.value)}
                      placeholder="123 456"
                      aria-invalid={Boolean(mfaError)}
                      required
                    />
                  </label>
                  <Button
                    type="submit"
                    disabled={busyAction === "mfa-enable" || mfaCode.replace(/\s/g, "").length !== 6}
                  >
                    {busyAction === "mfa-enable" ? "Verifying..." : "Turn on"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setMfaSetup(null)}
                  >
                    Cancel
                  </Button>
                </div>
                {mfaError && (
                  <p role="alert" className="text-xs text-destructive">
                    {mfaError}
                  </p>
                )}
              </form>
            ) : (
              <>
                <Button
                  onClick={() => void startMfaSetup()}
                  disabled={Boolean(busyAction) || mfaEnabled === null}
                >
                  <KeyRound />
                  {busyAction === "mfa-setup" ? "Starting..." : "Set up"}
                </Button>
                {mfaError && (
                  <p role="alert" className="mt-3 text-xs text-destructive">
                    {mfaError}
                  </p>
                )}
              </>
            )}
          </SectionCard>

          <SectionCard
            icon={<EyeOff />}
            title="Visibility"
            description="Nothing you add here is shared with recruiters or other users."
          >
            <ul className="space-y-2.5 text-sm leading-6 text-muted-foreground">
              {[
                "Recruiter access stays off unless you explicitly publish your profile.",
                "Contact details, CVs and application history are encrypted at rest.",
                "AI features only send text you choose to submit.",
              ].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check className="mt-1 size-4 shrink-0 text-success" />
                  {item}
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard
            icon={<Download />}
            title="Your data"
            description="Download everything LazyHire stores about you as JSON, or delete it permanently."
          >
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => void exportData()}
                disabled={Boolean(busyAction)}
              >
                <Download />
                {busyAction === "export" ? "Preparing..." : "Export data"}
              </Button>
              <Button
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmingDelete(true)}
                disabled={Boolean(busyAction)}
              >
                <Trash2 />
                Delete account
              </Button>
            </div>
            {confirmingDelete && (
              <div
                role="alertdialog"
                aria-labelledby="delete-account-title"
                aria-describedby="delete-account-description"
                className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-4"
              >
                <h3
                  id="delete-account-title"
                  className="text-sm font-semibold text-destructive"
                >
                  Permanently delete this account?
                </h3>
                <p
                  id="delete-account-description"
                  className="mt-2 text-xs leading-5 text-muted-foreground"
                >
                  This removes saved jobs, CV uploads, drafts, sessions and
                  account history. It cannot be undone.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={Boolean(busyAction)}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void deleteAccount()}
                    disabled={Boolean(busyAction)}
                  >
                    {busyAction === "delete"
                      ? "Deleting..."
                      : "Permanently delete"}
                  </Button>
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard
            icon={<LogOut />}
            title="Sessions"
            description="Signed in on a shared or lost device? End every active session, including this one."
          >
            <Button
              variant="secondary"
              onClick={() => void revokeAll()}
              disabled={Boolean(busyAction)}
            >
              <LogOut />
              {busyAction === "revoke-all"
                ? "Signing out..."
                : "Sign out everywhere"}
            </Button>
          </SectionCard>
        </div>
        {message && (
          <p
            role="status"
            className="mt-6 rounded-md border bg-card px-4 py-3 text-sm text-muted-foreground"
          >
            {message}
          </p>
        )}
      </div>
    </AppShell>
  );
}
