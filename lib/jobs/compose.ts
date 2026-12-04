/**
 * Gmail's web compose window, pre-filled. Opening Gmail directly works the same
 * on every machine, unlike mailto:, which depends on a configured desktop
 * mail client and silently does nothing on many Windows installs.
 */
const MAX_URL_LENGTH = 7_500;

export interface ComposeFields {
  to?: string | null;
  subject?: string;
  body?: string;
}

function query(fields: ComposeFields) {
  const parts = ["view=cm", "fs=1", "tf=1"];
  if (fields.to) parts.push(`to=${encodeURIComponent(fields.to)}`);
  if (fields.subject) parts.push(`su=${encodeURIComponent(fields.subject)}`);
  if (fields.body) parts.push(`body=${encodeURIComponent(fields.body)}`);
  return parts.join("&");
}

export function gmailComposeUrl(fields: ComposeFields): string {
  let body = fields.body ?? "";
  let url = `https://mail.google.com/mail/?${query({ ...fields, body })}`;
  // Very long drafts can exceed what browsers and Gmail accept in a URL;
  // trim the body (the user still has the full copy on the clipboard).
  while (url.length > MAX_URL_LENGTH && body.length > 200) {
    body = `${body.slice(0, Math.floor(body.length * 0.8)).trimEnd()}\n\n[Message shortened. Paste the full copy from LazyHire.]`;
    url = `https://mail.google.com/mail/?${query({ ...fields, body })}`;
  }
  return url;
}

export function mailtoUrl(fields: ComposeFields): string {
  const params: string[] = [];
  if (fields.subject) params.push(`subject=${encodeURIComponent(fields.subject)}`);
  if (fields.body) params.push(`body=${encodeURIComponent(fields.body)}`);
  return `mailto:${encodeURIComponent(fields.to ?? "")}${params.length ? `?${params.join("&")}` : ""}`;
}

/** Opens Gmail compose in a new tab without giving the new page a handle back to LazyHire. */
export function openGmail(fields: ComposeFields) {
  window.open(gmailComposeUrl(fields), "_blank", "noopener,noreferrer");
}
