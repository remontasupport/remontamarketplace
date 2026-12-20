"use client";

// The definition holds the contract's Zod schemas, which cannot cross from a Server Component to a Client Component, so
// the client side imports it here (the trap in CLAUDE.md). Inside the marketing site's modal (?embed=1) the thank-you
// page stays embedded too.
import { useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import type { Backend } from "@remonta/form-engine";
import { isEmbedded, withEmbed } from "@/features/intake/embed";
import { saveIntakeHandoff } from "@/features/intake/handoff";
import { IntakeFrameBridge } from "@/features/intake/IntakeFrameBridge";
import { FormWizard } from "../FormWizard";
import { clientIntakeForm } from "./clientIntake";

export function ClientIntakeWizard({ backend }: { backend: Backend }) {
  const embedded = isEmbedded(useSearchParams());
  const definition = useMemo(() => ({ ...clientIntakeForm, successRedirect: withEmbed(clientIntakeForm.successRedirect, embedded) }), [embedded]);
  // Accepted: keep the answers in this tab for the client sign-up behind "Create your account".
  const onAccepted = useCallback((values: Record<string, unknown>) => saveIntakeHandoff(window.sessionStorage, values), []);
  return (
    <>
      <IntakeFrameBridge />
      <FormWizard definition={definition} backend={backend} onAccepted={onAccepted} />
    </>
  );
}
