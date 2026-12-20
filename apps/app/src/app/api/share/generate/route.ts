import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth.config";
import { sharePathFor } from '@/lib/profileData';
import { UserRole } from '@/types/auth';

/**
 * POST /api/share/generate
 * The path of a worker's permanent share link (lib/shareLink.ts), from their user id
 * Requires admin authentication
 */
export async function POST(request: NextRequest) {
  try {
    // Check authentication
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== UserRole.ADMIN) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { userId } = body;

    if (typeof userId !== 'string' || !userId) {
      return NextResponse.json(
        { success: false, error: 'userId is required' },
        { status: 400 }
      );
    }

    const path = await sharePathFor({ userId });
    if (!path) {
      return NextResponse.json(
        { success: false, error: 'No active worker with this account' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      path
    });

  } catch (error) {
    console.error('Error making a share link:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to make the link' },
      { status: 500 }
    );
  }
}
