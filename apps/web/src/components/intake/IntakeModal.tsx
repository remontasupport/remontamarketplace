'use client'

// client-intake U3: "Find support" opens the intake form in a modal, at once. The form (the app's /get-started) is
// loaded in the background when the page is idle, so opening only shows it. One frame per page: closing keeps what was
// typed; after the request is sent, closing starts the next opening afresh. On phones the modal fills the screen.
//
// `openAt(path)`: from the navigation, Find support first goes to its page, and the modal opens once that page shows
// (it opened over whatever page you were on, e.g. Get in Touch, which read as odd). The frame lives in the root layout,
// so it is still loaded after the move.
//
// `useOpenIntakeOnArrival()`: a page that shows the modal by itself once it has painted (the Get in Touch page).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { INTAKE_FRAME_URL, intakeMessage } from './intakeFrame'
import '@/styles/intake-modal.css'

type IntakeModal = { open: () => void; openAt: (path: string) => void; preload: () => void; openAfterPaint: () => () => void }
const Ctx = createContext<IntakeModal | null>(null)

/** The modal's controls, or null outside the provider (a link then simply navigates). */
export const useIntakeModal = () => useContext(Ctx)

const INITIAL_HEIGHT = 640
/** After arriving on the page, how long it shows on its own before the modal opens. */
const ARRIVAL_DELAY_MS = 350

/** Opens the modal once the page under it has painted and shown briefly. Returns the cleanup. */
function afterPaint(fn: () => void) {
  let timer = 0
  const frame = requestAnimationFrame(() => {
    timer = window.setTimeout(fn, ARRIVAL_DELAY_MS)
  })
  return () => {
    cancelAnimationFrame(frame)
    window.clearTimeout(timer)
  }
}

/** Opens the intake modal once the calling page has shown (Get in Touch). Outside the provider it does nothing. */
export function useOpenIntakeOnArrival() {
  const modal = useIntakeModal()
  useEffect(() => modal?.openAfterPaint(), [modal])
}

export function IntakeModalProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false) // the frame exists (preloaded or opened)
  const [isOpen, setIsOpen] = useState(false)
  const [height, setHeight] = useState(INITIAL_HEIGHT)
  const [generation, setGeneration] = useState(0) // a new frame after a sent request
  const done = useRef(false)
  const opener = useRef<HTMLElement | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const pathname = usePathname()
  const router = useRouter()
  const pendingPath = useRef<string | null>(null)

  const preload = useCallback(() => setLoaded(true), [])
  const open = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null
    setLoaded(true)
    setIsOpen(true)
  }, [])
  const openAfterPaint = useCallback(() => afterPaint(open), [open])
  const openAt = useCallback(
    (path: string) => {
      if (pathname === path) return open()
      pendingPath.current = path
      setLoaded(true)
      router.push(path)
    },
    [pathname, router, open],
  )

  // Arrived where openAt was heading: let the page paint and show briefly, then open.
  useEffect(() => {
    if (!pendingPath.current || pendingPath.current !== pathname) return
    pendingPath.current = null
    return afterPaint(open)
  }, [pathname, open])

  const close = useCallback(() => {
    setIsOpen(false)
    if (done.current) {
      done.current = false
      setHeight(INITIAL_HEIGHT)
      setGeneration((g) => g + 1)
    }
    opener.current?.focus?.()
  }, [])

  // Messages from the frame: only from the app's origin, only the two known shapes.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const m = intakeMessage(event)
      if (m?.type === 'remonta-intake:height') setHeight(m.height)
      if (m?.type === 'remonta-intake:done') done.current = true
      if (m?.type === 'remonta-intake:close') close()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [close])

  // Open: Escape closes, the page behind does not scroll, focus starts on the close button.
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButton.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [isOpen, close])

  return (
    <Ctx.Provider value={{ open, openAt, preload, openAfterPaint }}>
      {children}
      {loaded && (
        <div className={`intake-modal-root ${isOpen ? 'open' : ''}`} aria-hidden={!isOpen} inert={!isOpen}>
          <div className="intake-modal-backdrop" onClick={close} />
          <div className="intake-modal" role="dialog" aria-modal="true" aria-labelledby="intake-modal-title">
            {/* Focus stays in the dialog: Tab past the form comes back to the close button, Shift+Tab before it too. */}
            <span tabIndex={0} onFocus={() => closeButton.current?.focus()} />
            <div className="intake-modal-header">
              <h2 id="intake-modal-title" className="intake-modal-title">
                Find support
              </h2>
              <button ref={closeButton} type="button" className="intake-modal-close" onClick={close} aria-label="Close">
                <XMarkIcon aria-hidden="true" />
              </button>
            </div>
            <div className="intake-modal-body">
              <iframe key={generation} src={INTAKE_FRAME_URL} title="Find support form" className="intake-modal-frame" style={{ height }} allow="clipboard-write" />
            </div>
            <span tabIndex={0} onFocus={() => closeButton.current?.focus()} />
          </div>
        </div>
      )}
    </Ctx.Provider>
  )
}
