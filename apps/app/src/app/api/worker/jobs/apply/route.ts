/**
 * PATCH /api/worker/jobs/apply
 * Withdraws an existing application.
 * Body: { jobId: string }
 *
 * Applying moved to apps/api (apply-profile-image U2): POST /v1/worker/jobs/:jobId/applications, called by the
 * dashboard's Apply dialog (features/worker/apply.ts). It saves the application and tells n8n through its outbox.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth.config'
import { authPrisma } from '@/lib/auth-prisma'
import { UserRole } from '@/types/auth'

export async function PATCH(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (session.user.role !== UserRole.WORKER) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { jobId } = body

    if (!jobId || typeof jobId !== 'string') {
      return NextResponse.json({ error: 'jobId is required' }, { status: 400 })
    }

    const application = await authPrisma.jobApplication.findUnique({
      where: { jobId_workerId: { jobId, workerId: session.user.id } },
      select: { id: true, status: true },
    })

    if (!application) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 })
    }

    if (application.status === 'WITHDRAWN') {
      return NextResponse.json({ error: 'Application already withdrawn' }, { status: 409 })
    }

    await authPrisma.jobApplication.update({
      where: { jobId_workerId: { jobId, workerId: session.user.id } },
      data: { status: 'WITHDRAWN' },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
