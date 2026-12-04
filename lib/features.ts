/**
 * Product surfaces that can be switched off without deleting their code.
 *
 * NEXT_PUBLIC_ values are inlined at build time, so the same flag hides the
 * navigation link in the browser bundle and blocks the routes on the server.
 * Changing it needs a rebuild (or a dev-server restart).
 */
export const CAREER_OS_ENABLED = process.env.NEXT_PUBLIC_CAREER_OS === "true";

/** Paths that belong to Career OS, including the career tutor it hosts. */
export function isCareerOsPath(pathname: string) {
  return /^\/(career-os|api\/career-os|api\/career-tutor)(\/|$)/.test(pathname);
}
