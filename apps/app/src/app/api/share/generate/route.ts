import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth.config";
import { authPrisma } from '@/lib/auth-prisma';
import { shareTokenFor } from '@/lib/shareToken';
import { UserRole } from '@/types/auth';

/**
 * POST /api/share/generate
 * A worker's permanent share token (lib/shareToken.ts), from their user id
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

    const worker = await authPrisma.workerProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!worker) {
      return NextResponse.json(
        { success: false, error: 'Worker not found' },
        { status: 404 }
      );
    }

    const token = shareTokenFor(worker.id);
    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Share links are not set up' },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      token
    });

  } catch (error) {
    console.error('Error generating share token:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate token' },
      { status: 500 }
    );
  }
}
