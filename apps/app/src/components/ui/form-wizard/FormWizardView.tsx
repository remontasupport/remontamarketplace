"use client";

// The wizard's layout: intro card, banners, progress, the current step's fields,
// status messages and navigation. Presentational only -- everything it shows and
// does comes in through props (see features/forms/FormWizard for the wiring).
import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

export type WizardStatus = { kind: "idle" } | { kind: "sending" } | { kind: "uploading" } | { kind: "retrying" } | { kind: "waiting-for-connection" } | { kind: "failed"; message: string };

export interface WizardNotice {
  title: string;
  text: string;
  proceed: string;
  cancel: string;
}

/** The intro card; with a `notice`, its button first shows the notice (signup-abn-agreement R1): Proceed starts, Cancel closes. */
export function WizardIntro({ title, text, button, notice, onStart }: { title: string; text: string; button: string; notice?: WizardNotice; onStart: () => void }) {
  const [noticeOpen, setNoticeOpen] = useState(false);
  return (
    <div className="bg-gray-50 min-h-screen flex items-center justify-center">
      <div className="max-w-2xl mx-auto px-4">
        <Card>
          <CardContent className="p-12 text-center space-y-6">
            <h1 className="text-4xl text-gray-900 font-cooper">{title}</h1>
            <div className="bg-[#EDEFF3] rounded-lg p-6 text-left max-w-lg mx-auto">
              <p className="text-lg text-center text-[#0C1628] font-poppins font-medium mb-4">{text}</p>
            </div>
            <div className="pt-4">
              <Button onClick={notice ? () => setNoticeOpen(true) : onStart} className="bg-[#0C1628] hover:bg-[#A3DEDE] text-white px-8 py-3 text-lg font-poppins font-medium rounded-lg transition-colors duration-200 border-0">
                {button}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      {notice && (
        <Dialog open={noticeOpen} onOpenChange={setNoticeOpen}>
          {/* Fades in from just above (user 2026-11-19), instead of the shared dialog's slide in from the side and zoom. */}
          <DialogContent className="sm:max-w-md data-[state=open]:[--tw-enter-translate-x:0]! data-[state=open]:[--tw-enter-translate-y:-1.5rem]! data-[state=open]:[--tw-enter-scale:1]! data-[state=closed]:[--tw-exit-translate-x:0]! data-[state=closed]:[--tw-exit-translate-y:-1.5rem]! data-[state=closed]:[--tw-exit-scale:1]! duration-300">
            <DialogTitle className="font-cooper text-2xl text-gray-900">{notice.title}</DialogTitle>
            <DialogDescription className="font-poppins text-base text-[#0C1628]">{notice.text}</DialogDescription>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" onClick={() => setNoticeOpen(false)} className="font-poppins">
                {notice.cancel}
              </Button>
              <Button
                onClick={() => {
                  setNoticeOpen(false);
                  onStart();
                }}
                className="bg-[#0C1628] hover:bg-[#1a2740] text-white font-poppins"
              >
                {notice.proceed}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export interface FormWizardViewProps {
  stepTitle?: string;
  stepIndex: number;
  stepCount: number;
  offline: boolean;
  /** A message the step itself raised, e.g. the legacy "email already exists". */
  stepMessage?: string | null;
  status: WizardStatus;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
  children: ReactNode;
  /** The last step's button when idle; default "Complete Signup". */
  submitText?: string;
  /** One line above the step, e.g. "No account needed". */
  lead?: string;
}

export function FormWizardView({ stepTitle, stepIndex, stepCount, offline, stepMessage, status, onBack, onNext, onSubmit, children, submitText = "Complete Signup", lead }: FormWizardViewProps) {
  const last = stepIndex === stepCount - 1;
  const busy = status.kind === "sending" || status.kind === "uploading" || status.kind === "retrying" || status.kind === "waiting-for-connection";
  const submitLabel = { sending: "Submitting...", uploading: "Uploading photo...", retrying: "Still trying...", "waiting-for-connection": "Waiting for connection...", failed: "Try again", idle: submitText }[status.kind];

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (last) onSubmit();
        else onNext();
      }}
      className="bg-gray-50 min-h-screen py-12"
    >
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        {offline && (
          <div role="status" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 font-poppins text-sm text-amber-900">
            You&apos;re offline. Your details are saved on this device -- we&apos;ll carry on as soon as you&apos;re back online.
          </div>
        )}
        <Card>
          <CardHeader className="px-6 sm:px-8 lg:px-12">
            <Progress value={((stepIndex + 1) / stepCount) * 100} className="w-full" />
          </CardHeader>
          <CardContent className="space-y-6 px-6 sm:px-8 lg:px-12 py-8 pb-12">
            {lead && <p className="text-sm text-gray-600 font-poppins">{lead}</p>}
            {stepTitle && <h2 className="text-2xl font-semibold text-gray-900 font-poppins">{stepTitle}</h2>}
            {children}
            {stepMessage && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-600 text-sm font-poppins">{stepMessage}</p>
              </div>
            )}
            {status.kind === "retrying" && (
              <p role="status" className="font-poppins text-sm text-gray-700">
                Still trying -- the connection is slow. Please keep this page open.
              </p>
            )}
            {status.kind === "waiting-for-connection" && (
              <p role="status" className="font-poppins text-sm text-amber-800">
                Waiting for your connection to come back...
              </p>
            )}
            {status.kind === "failed" && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="text-red-700 text-sm font-poppins">{status.message}</p>
              </div>
            )}
            <div className="flex justify-between pt-6">
              <Button type="button" variant="outline" onClick={onBack} disabled={stepIndex === 0 || busy} className="flex items-center gap-2">
                <ChevronLeft className="w-4 h-4" />
                Previous
              </Button>
              <Button type="submit" disabled={busy} className="flex items-center gap-2">
                {last ? submitLabel : "Next"}
                {!last && <ChevronRight className="w-4 h-4" />}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
