"use client";

// The definition holds the contract's Zod schemas (class instances), which cannot
// cross from a Server Component to a Client Component. So the client side imports
// it here and the server page passes only the backend, which is plain data.
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import type { Backend } from "@remonta/form-engine";
import { APPLY_PARAM, withApply } from "@/lib/applyLink";
import { FormWizard } from "../FormWizard";
import { workerRegistrationForm } from "./workerRegistration";

export function WorkerRegistrationWizard({ backend }: { backend: Backend }) {
  // A shared job link (?apply=) is kept through to the success page, whose sign-in opens the job.
  const applyId = useSearchParams().get(APPLY_PARAM);
  const definition = useMemo(
    () => ({ ...workerRegistrationForm, successRedirect: withApply(workerRegistrationForm.successRedirect, applyId) }),
    [applyId],
  );
  return <FormWizard definition={definition} backend={backend} />;
}
