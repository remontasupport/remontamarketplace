import { redirect } from "next/navigation";
import { sharePathFor } from "@/lib/profileData";
import { verifyShareToken } from "@/lib/shareToken";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

/** A long share link from before 2026-12-17: on to the worker's short one (an invalid one shows "Link Invalid" there). */
export default async function LongShareLink({ params }: { params: Promise<{ token: string }> }) {
  const target = verifyShareToken((await params).token);
  redirect((target && (await sharePathFor(target))) ?? "/p/invalid");
}
