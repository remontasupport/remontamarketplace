"use client";

// Reports the page's height to the marketing-site modal whenever it changes (steps, errors, the suburb list), so the
// modal fits the form without a second scroll bar; and, on the thank-you page, that the request was sent.
//
// In a frame, full-screen minimum heights (`min-h-screen`) are turned off and the BODY is measured: the frame is sized
// to the reported height, so anything that fills the frame (min-h-screen, the document's own scrollHeight, which is
// never less than the frame) would let the modal grow and never shrink.
import { useEffect, useState } from "react";
import { postToParent } from "./embed";

export function IntakeFrameBridge({ done = false }: { done?: boolean }) {
  const [framed, setFramed] = useState(false);
  useEffect(() => {
    if (window.parent === window) return;
    setFramed(true);
    const report = () => postToParent({ type: "remonta-intake:height", height: Math.ceil(document.body.getBoundingClientRect().height) });
    const observer = new ResizeObserver(report);
    observer.observe(document.body);
    report();
    if (done) postToParent({ type: "remonta-intake:done" });
    // Escape closes the modal, unless something in the form used it (a dropdown closing itself).
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) postToParent({ type: "remonta-intake:close" });
    };
    document.addEventListener("keydown", onKey);
    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", onKey);
    };
  }, [done]);
  return framed ? <style>{`.min-h-screen{min-height:0!important}html,body{height:auto!important;min-height:0!important}`}</style> : null;
}
