// The read behind the public share link (/p/<name>-<code>): only what the resume prints (features/worker/resume.ts).
// Not a server action, so no browser can call it with a user id of its choosing.
import { authPrisma } from "@/lib/auth-prisma";
import { readAllPromoted } from "@/lib/w1/read";
import { HOME_PLACE_SELECT, homePlaceOf } from "@/lib/workerPlace";
import type { ResumeSource } from "@/features/worker/resume";
import { sharePath } from "@/lib/shareLink";
import type { ShareTarget } from "@/lib/shareToken";

/** A worker who has saved no additional info has no row for it. */
const NO_INFO = {
  languages: [], culturalBackground: [], religion: [], interests: [], lgbtqiaSupport: null, uniqueService: [],
  funFact: null, personality: null, nonSmoker: null, petFriendly: null,
};

/** The profile a share link opens; null when there is none or the account is not active (a suspended worker). */
export async function fetchSharedProfile(target: ShareTarget): Promise<ResumeSource | null> {
  try {
    // Fetch worker profile with related data
    const workerProfile = await authPrisma.workerProfile.findUnique({
      where: {
        ...target,
        user: { status: 'ACTIVE' },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        photos: true,
        introduction: true,
        ...HOME_PLACE_SELECT,
        hasVehicle: true,
        workerAdditionalInfo: {
          select: {
            languages: true,
            culturalBackground: true,
            religion: true,
            interests: true,
            lgbtqiaSupport: true,
            uniqueService: true,
            funFact: true,
            personality: true,
            nonSmoker: true,
            petFriendly: true,
          },
        },
      },
    });

    if (!workerProfile) {
      return null;
    }

    // Fetch worker services (now with arrays)
    const workerServices = await authPrisma.workerService.findMany({
      where: {
        workerProfileId: workerProfile.id,
      },
      select: {
        categoryId: true,
        categoryName: true,
        subcategoryIds: true,
        subcategoryNames: true,
      },
      orderBy: {
        categoryName: 'asc',
      },
    });

    // Transform services to expected format (arrays are already grouped)
    const servicesGrouped = workerServices.map(service => ({
      categoryId: service.categoryId,
      categoryName: service.categoryName,
      subcategories: service.subcategoryIds.map((id, index) => ({
        subcategoryId: id,
        subcategoryName: service.subcategoryNames[index] || '',
      })),
    }));

    const place = homePlaceOf(workerProfile);

    // Return comprehensive data
    return {
      profile: {
        firstName: workerProfile.firstName,
        lastName: workerProfile.lastName,
        photos: workerProfile.photos,
        introduction: workerProfile.introduction,
        city: place.city,
        state: place.state,
        postalCode: place.postalCode,
        hasVehicle: workerProfile.hasVehicle,
      },
      services: servicesGrouped,
      // W1 P5 — the four promoted fields come from their tables; everything
      // else on the row passes through untouched. The bank account is never selected: this feeds the public share
      // link (security fix H1, 2026-10-21).
      additionalInfo: {
        ...(workerProfile.workerAdditionalInfo ?? NO_INFO),
        ...(await readAllPromoted(workerProfile.id)),
      },
    };
  } catch (error) {
    console.error('Error fetching shared profile:', error);
    return null;
  }
}

/** The short link of the worker a share link is for; null under the same rule as fetchSharedProfile. */
export async function sharePathFor(target: ShareTarget): Promise<string | null> {
  const worker = await authPrisma.workerProfile.findUnique({
    where: { ...target, user: { status: 'ACTIVE' } },
    select: { firstName: true, lastName: true, shareCode: true },
  });
  return worker && sharePath(worker);
}
