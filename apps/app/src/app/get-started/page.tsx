import type { Metadata } from "next";
import { Suspense } from "react";
import SimpleHeader from "@/components/ui/layout/SimpleHeader";
import { SignupUnavailable } from "@/components/ui/form-wizard/SignupUnavailable";
import { ClientIntakeWizard } from "@/features/forms/definitions/ClientIntakeWizard";
import { EMBED_PARAM } from "@/features/intake/embed";
import { resolveBackend } from "@/lib/registration-backend";

export const metadata: Metadata = {
  title: "Find support | Remonta",
  description: "Tell us what support you need. No account needed: our client care team will contact you within 1 business day.",
};

// The backend is read on the server per request, like the worker sign-up's.
export const dynamic = "force-dynamic";

/**
 * The client intake (client-intake U2): no account needed. Opened as a page from a link, or inside the marketing site's
 * modal (?embed=1: no header; next.config.ts lets only Remonta's sites frame it).
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const embedded = (await searchParams)[EMBED_PARAM] === "1";
  const backend = resolveBackend(process.env);
  return (
    <div className="min-h-screen bg-white">
      {!embedded && <SimpleHeader />}
      {backend ? (
        <Suspense>
          <ClientIntakeWizard backend={backend} />
        </Suspense>
      ) : (
        <SignupUnavailable />
      )}
    </div>
  );
}
