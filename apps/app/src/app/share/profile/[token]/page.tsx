"use client";

import * as React from 'react';
import { use } from "react";
import ProfileResume from "@/components/profile/ProfileResume";
import Loader from "@/components/ui/Loader";
import type { ResumeContent } from "@/features/worker/resume";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default function PublicProfilePage({ params }: PageProps) {
  const resolvedParams = use(params);
  const token = resolvedParams.token;

  const [resume, setResume] = React.useState<ResumeContent | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const loadProfile = async () => {
      try {
        setIsLoading(true);

        // Fetch profile data using the token via API
        const response = await fetch(`/api/share/profile?token=${encodeURIComponent(token)}`);
        const data = await response.json();

        if (!response.ok || !data.success) {
          setError(data.error || "Invalid or expired share link");
          setIsLoading(false);
          return;
        }

        setResume(data.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load profile");
      } finally {
        setIsLoading(false);
      }
    };

    if (token) {
      loadProfile();
    }
  }, [token]);

  // Show loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <Loader size="lg" />
          <p className="mt-4 text-gray-600">Loading profile...</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error || !resume) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center max-w-md p-6">
          <div className="text-red-500 text-5xl mb-4">⚠️</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Link Invalid</h1>
          <p className="text-gray-600 mb-4">
            {error || "This profile link is invalid or has expired."}
          </p>
          <p className="text-sm text-gray-500">
            Please contact the person who shared this link with you.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="resume-screen">
      <ProfileResume content={resume} />
    </div>
  );
}
