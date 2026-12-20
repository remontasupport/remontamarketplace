'use client'

// client-intake U3: the intake form (the app's /get-started) in a modal. It opens from the Sign up menu's "I want to
// find support" card ("Just need help now? Request a service without an account"). The form is loaded in the
// background when the page is idle, so opening only shows it. One frame per page: closing keeps what was typed; after
// the request is sent, closing starts the next opening afresh. On phones the modal fills the screen.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { INTAKE_FRAME_URL, intakeMessage } from './intakeFrame'
import '@/styles/intake-modal.css'

type IntakeModal = { open: () => void; preload: () => void }
const Ctx = createContext<IntakeModal | null>(null)

/** The modal's controls, or null outside the provider. */
export const useIntakeModal = () => useContext(Ctx)

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }

/** The modal's controls, after loading the form in the background once the page is idle. */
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

const INITIAL_HEIGHT = 640

export function IntakeModalProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false) // the frame exists (preloaded or opened)
  const [isOpen, setIsOpen] = useState(false)
  const [height, setHeight] = useState(INITIAL_HEIGHT)
  const [generation, setGeneration] = useState(0) // a new frame after a sent request
  const done = useRef(false)
  const opener = useRef<HTMLElement | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  const preload = useCallback(() => setLoaded(true), [])
  const open = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null
    setLoaded(true)
    setIsOpen(true)
  }, [])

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
    <Ctx.Provider value={{ open, preload }}>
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
