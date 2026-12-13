/**
 * An image of a page element (the worker's profile), made in the browser with html-to-image.
 *
 * Used by the dashboard Apply (the JPEG sent to n8n) and the admin profile downloads. The capture
 * changes the element for a moment (a fixed width, a class, hidden parts, style overrides) and puts
 * every change back afterwards, whether the capture succeeds or fails.
 */

export interface CaptureOptions {
  format?: 'jpeg' | 'png'
  quality?: number
  pixelRatio?: number
  /** Fix the element's width (and max-width) in px during the capture, for a consistent layout. */
  width?: number
  /** A class added to the element during the capture (e.g. `downloading`). */
  className?: string
  /** Selectors, inside the element, hidden during the capture. */
  hide?: string[]
  /** Inline styles set during the capture: [element, { property: value }]. */
  styles?: Array<[HTMLElement | null | undefined, Record<string, string>]>
  /** Milliseconds to wait after the changes, before the capture, for layout to settle. */
  settleMs?: number
}

/** Returns the image as a data URL. */
export async function captureElementImage(element: HTMLElement, options: CaptureOptions = {}): Promise<string> {
  const { format = 'jpeg', quality = 0.95, pixelRatio = 2, width, className, hide = [], styles = [], settleMs = 150 } = options
  const restores: Array<() => void> = []
  const setStyle = (el: HTMLElement, property: string, value: string) => {
    const previous = el.style.getPropertyValue(property)
    el.style.setProperty(property, value)
    restores.push(() => el.style.setProperty(property, previous))
  }

  try {
    if (width !== undefined) {
      setStyle(element, 'width', `${width}px`)
      setStyle(element, 'max-width', `${width}px`)
    }
    if (className && !element.classList.contains(className)) {
      element.classList.add(className)
      restores.push(() => element.classList.remove(className))
    }
    for (const selector of hide) {
      element.querySelectorAll<HTMLElement>(selector).forEach((el) => setStyle(el, 'display', 'none'))
    }
    for (const [el, values] of styles) {
      if (el) for (const [property, value] of Object.entries(values)) setStyle(el, property, value)
    }
    void element.getBoundingClientRect()
    if (settleMs > 0) await new Promise((resolve) => setTimeout(resolve, settleMs))

    const { toJpeg, toPng } = await import('html-to-image')
    const render = format === 'png' ? toPng : toJpeg
    return await render(element, { quality, pixelRatio, backgroundColor: '#ffffff' })
  } finally {
    for (const restore of restores.reverse()) restore()
  }
}

/** Saves a data URL as a file on the device (the admin downloads). */
export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const link = document.createElement('a')
  link.download = fileName
  link.href = dataUrl
  link.click()
}

/** `FirstL_Profile.<ext>`, the admin downloads' file name. */
export function profileFileName(firstName: string | undefined, lastName: string | undefined, ext: string): string {
  return `${firstName ?? ''}${lastName?.charAt(0) ?? ''}_Profile.${ext}`
}

/** The largest profile image the dashboard Apply sends: under Vercel's 4.5 MB request body limit, with room to spare. */
export const MAX_PROFILE_IMAGE_BYTES = 4 * 1024 * 1024

/** A data URL as a Blob (decoded here: a fetch of a data: URL can be refused by the page's connect-src policy). */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header = '', base64 = ''] = dataUrl.split(',', 2)
  const type = /^data:([^;,]+)/.exec(header)?.[1] ?? 'application/octet-stream'
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type })
}

/**
 * The dashboard Apply's image: the element as the worker sees it, as a JPEG within MAX_PROFILE_IMAGE_BYTES (a second,
 * lighter try for a very long profile). Null when it cannot be made: the application goes without it.
 */
export async function captureProfileJpeg(element: HTMLElement): Promise<Blob | null> {
  for (const attempt of [{ pixelRatio: 2, quality: 0.9 }, { pixelRatio: 1, quality: 0.8 }]) {
    try {
      const blob = dataUrlToBlob(await captureElementImage(element, { ...attempt, settleMs: 0 }))
      if (blob.size <= MAX_PROFILE_IMAGE_BYTES) return blob
    } catch (error) {
      console.error('[Apply] profile image failed', error)
      return null
    }
  }
  return null
}
