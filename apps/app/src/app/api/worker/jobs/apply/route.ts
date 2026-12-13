/**
 * POST /api/worker/jobs/apply
 * Creates a job application. Idempotent — safe to call multiple times.
 * Body: multipart { jobId, profileImage? } (the dashboard Apply), or JSON { jobId } (pages loaded before 2026-12-13).
 *
 * After a multipart apply the server sends the n8n job-apply webhook (N8N_JOB_APPLY_WEBHOOK_URL), in the background:
 * multipart { fullName, email, mobile, userId, zohoId, profileImage? (JPEG of the profile the worker saw) }.
 * A JSON apply sends nothing: those older pages post the webhook from the browser themselves.
 * Neither the image nor the webhook can fail the application.
 *
 * PATCH /api/worker/jobs/apply
 * Withdraws an existing application.
 * Body: { jobId: string }
 */

import { NextRequest, NextResponse, after } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth.config'
import { authPrisma } from '@/lib/auth-prisma'
import { UserRole } from '@/types/auth'
import { MAX_PROFILE_IMAGE_BYTES } from '@/lib/profileImage'

/** The image if it is a JPEG within the limit (type, size and the FF D8 FF signature), otherwise null. */
async function acceptedImage(value: FormDataEntryValue | null): Promise<Blob | null> {
  if (!(value instanceof Blob) || value.size === 0) return null
  if (value.type !== 'image/jpeg' || value.size > MAX_PROFILE_IMAGE_BYTES) return null
  const head = new Uint8Array(await value.slice(0, 3).arrayBuffer())
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff ? value : null
}

async function sendApplyWebhook(input: { userId: string; email: string; jobId: string; zohoId: string; image: Blob | null }) {
  const url = process.env.N8N_JOB_APPLY_WEBHOOK_URL
  if (!url) {
    console.error('[Job apply] N8N_JOB_APPLY_WEBHOOK_URL is not set: webhook not sent', { jobId: input.jobId, userId: input.userId })
    return
  }
  try {
    const profile = await authPrisma.workerProfile.findUnique({
      where: { userId: input.userId },
      select: { firstName: true, lastName: true, mobile: true },
    })
    const form = new FormData()
    form.append('fullName', [profile?.firstName, profile?.lastName].filter(Boolean).join(' '))
    form.append('email', input.email)
    form.append('mobile', profile?.mobile ?? '')
    form.append('userId', input.userId)
    form.append('zohoId', input.zohoId)
    if (input.image) form.append('profileImage', input.image, 'profile.jpeg')
    const res = await fetch(url, { method: 'POST', body: form })
    if (!res.ok) throw new Error(`n8n answered ${res.status}`)
  } catch (error) {
    console.error('[Job apply] webhook failed', { jobId: input.jobId, userId: input.userId, error: error instanceof Error ? error.message : error })
  }
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (session.user.role !== UserRole.WORKER) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const isMultipart = (request.headers.get('content-type') ?? '').startsWith('multipart/form-data')
    let jobId: unknown
    let image: Blob | null = null
    if (isMultipart) {
      const form = await request.formData()
      jobId = form.get('jobId')
      image = await acceptedImage(form.get('profileImage'))
      if (form.get('profileImage') && !image) {
        console.warn('[Job apply] profile image refused (not a JPEG, or too large): applying without it', { userId: session.user.id })
      }
    } else {
      jobId = (await request.json()).jobId
    }

    if (!jobId || typeof jobId !== 'string') {
      return NextResponse.json({ error: 'jobId is required' }, { status: 400 })
    }

    // Verify the job exists and is active
    const job = await authPrisma.job.findUnique({
      where: { id: jobId },
      select: { id: true, active: true, zohoId: true },
    })

    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 })
    }

    if (!job.active) {
      return NextResponse.json({ error: 'This job is no longer active' }, { status: 410 })
    }

    // Upsert — re-applying after withdrawal resets status back to PENDING
    const application = await authPrisma.jobApplication.upsert({
      where: {
        jobId_workerId: { jobId, workerId: session.user.id },
      },
      update: { status: 'PENDING' },
      create: {
        jobId,
        workerId: session.user.id,
        status: 'PENDING',
      },
    })

    if (isMultipart) {
      // after() keeps the function alive until it is sent; a bare promise is dropped once Vercel freezes it.
      const input = { userId: session.user.id, email: session.user.email ?? '', jobId, zohoId: job.zohoId, image }
      after(() => sendApplyWebhook(input))
    }

    return NextResponse.json({ success: true, applicationId: application.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}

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
