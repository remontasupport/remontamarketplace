"use client";

// Reports the page's height to the marketing-site modal whenever it changes (steps, errors, the suburb list), so the
// modal fits the form without a second scroll bar; and, on the thank-you page, that the request was sent.
import { useEffect } from "react";
import { postToParent } from "./embed";

export function IntakeFrameBridge({ done = false }: { done?: boolean }) {
  useEffect(() => {
    if (window.parent === window) return;
    const report = () => postToParent({ type: "remonta-intake:height", height: Math.ceil(document.documentElement.scrollHeight) });
    const observer = new ResizeObserver(report);
    observer.observe(document.body);
    report();
    if (done) postToParent({ type: "remonta-intake:done" });
    return () => observer.disconnect();
  }, [done]);
  return null;
}
