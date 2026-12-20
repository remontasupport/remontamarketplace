'use client'

// A "Find support" link: a plain click goes to Get in Touch (/contact) and opens the intake modal once that page shows, or,
// with `inPlace` (the home page's hero), opens it over the current page. A new-tab click, or no JavaScript, simply
// reaches /find-support. Mounting one preloads the form when the page is idle, so the modal opens at once.
import { useEffect, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { FIND_SUPPORT_PATH, INTAKE_MODAL_PAGE } from './intakeFrame'
import { useIntakeModal } from './IntakeModal'

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }

export function usePreloadIntake() {
  const modal = useIntakeModal()
  useEffect(() => {
    if (!modal) return
    const w = window as IdleWindow
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(modal.preload, { timeout: 4000 })
      return () => w.cancelIdleCallback?.(id)
    }
    const t = window.setTimeout(modal.preload, 2500)
    return () => window.clearTimeout(t)
  }, [modal])
  return modal
}

/** True for a click that should open the modal: the main button, no modifier (those mean "new tab/window"). */
export const isPlainClick = (e: Pick<MouseEvent, 'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'defaultPrevented'>) =>
  !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

export function FindSupportLink({ className, children, onOpen, inPlace = false }: { className?: string; children: ReactNode; onOpen?: () => void; inPlace?: boolean }) {
  const modal = usePreloadIntake()
  return (
    <Link
      href={FIND_SUPPORT_PATH}
      className={className}
      onClick={(e) => {
        if (!modal || !isPlainClick(e)) return
        e.preventDefault()
        onOpen?.()
        if (inPlace) modal.open()
        else modal.openAt(INTAKE_MODAL_PAGE)
      }}
    >
      {children}
    </Link>
  )
}
