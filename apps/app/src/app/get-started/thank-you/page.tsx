"use client";

// After the client intake (client-intake U2). Inside the marketing site's modal the account link opens in the main
// window, not in the frame.
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle } from "lucide-react";
import { INTAKE_ACCEPTED_MESSAGE } from "@remonta/api-contract";
import SimpleHeader from "@/components/ui/layout/SimpleHeader";
import { isEmbedded } from "@/features/intake/embed";
import { IntakeFrameBridge } from "@/features/intake/IntakeFrameBridge";

export default function IntakeThankYou() {
  // useSearchParams needs a Suspense boundary for the page to build.
  return (
    <Suspense>
      <ThankYou />
    </Suspense>
  );
}

function ThankYou() {
  const embedded = isEmbedded(useSearchParams());
  return (
    <div className="min-h-screen bg-white">
      {!embedded && <SimpleHeader />}
      <IntakeFrameBridge done />
      <div className="mx-auto max-w-xl px-6 py-12 text-center font-poppins">
        <CheckCircle className="mx-auto h-14 w-14 text-green-600" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold text-gray-900">We&apos;ve received your request</h1>
        <p className="mt-3 text-gray-700">{INTAKE_ACCEPTED_MESSAGE}</p>
        <p className="mt-2 text-sm text-gray-600">We&apos;ve also sent a copy to your email.</p>
        <div className="mt-8 rounded-lg border border-gray-200 p-5 text-left">
          <p className="font-medium text-gray-900">Want to see support workers near you?</p>
          <p className="mt-1 text-sm text-gray-600">Create a free account to browse workers and message them yourself.</p>
          <Link
            href="/registration/clients"
            target={embedded ? "_top" : undefined}
            className="mt-4 inline-block rounded-md bg-[#0C1628] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0C1628]/90"
          >
            Create your account
          </Link>
        </div>
      </div>
    </div>
  );
}
