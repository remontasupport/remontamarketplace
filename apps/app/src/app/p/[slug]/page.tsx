import { cache } from "react";
import type { Metadata } from "next";
import ProfileResume from "@/components/profile/ProfileResume";
import { resumeContent } from "@/features/worker/resume";
import { fetchSharedProfile } from "@/lib/profileData";
import { shareCodeOf } from "@/lib/shareLink";

// Read on every visit: a worker's change shows at once, and a suspended worker's page is gone at once.
export const dynamic = "force-dynamic";

interface PageProps { params: Promise<{ slug: string }> }

/** The resume behind a short share link, only what the page prints; read once for the metadata and the page. */
const resumeOf = cache(async (slug: string) => {
  const shareCode = shareCodeOf(slug);
  const profile = shareCode && (await fetchSharedProfile({ shareCode }));
  return profile ? resumeContent(profile) : null;
});

/** What a message or an email shows under the link. Never listed by search engines. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resume = await resumeOf((await params).slug);
  const title = resume ? `${resume.name} - ${resume.roles} | Remonta` : "Shared Profile | Remonta";
  const description = resume ? `View ${resume.name}'s support worker profile on Remonta.` : "View a shared support worker profile on Remonta.";
  const images = [resume?.photo || "/logo/logo-icon-dark.png"];
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, siteName: "Remonta Services", images, locale: "en_AU", type: "profile" },
    twitter: { card: "summary", title, description, images },
  };
}

export default async function SharedProfilePage({ params }: PageProps) {
  const resume = await resumeOf((await params).slug);
  if (!resume) return <LinkInvalid />;
  return (
    <div className="resume-screen">
      <ProfileResume content={resume} />
    </div>
  );
}

function LinkInvalid() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center max-w-md p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Link Invalid</h1>
        <p className="text-gray-600 mb-4">This profile link is invalid or no longer available.</p>
        <p className="text-sm text-gray-500">Please contact the person who shared this link with you.</p>
      </div>
    </div>
  );
}
