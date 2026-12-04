import type { Metadata } from "next";
import { redirect } from "next/navigation";
import "@/app/career-tutor.css";
import { CareerOsWorkspace } from "@/components/career-os/career-os-workspace";
import { CAREER_OS_ENABLED } from "@/lib/features";

export const metadata: Metadata = { title: "Career OS" };

export default function CareerOsPage() {
  // The proxy already redirects; this keeps the page closed if it is bypassed.
  if (!CAREER_OS_ENABLED) redirect("/");
  return <CareerOsWorkspace />;
}
