"use client";

// Wires one form definition to React: react-hook-form holds the values; the
// engine (@remonta/form-engine) decides validation, steps, the draft, the request
// and the retries; the browser adapters supply storage, connectivity, reCAPTCHA
// and image shrinking. No JSX here -- the view is components/ui/form-wizard.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import {
  clearDraft,
  defaultsOf,
  formSchemaFor,
  keysOfStep,
  loadDraft,
  neverSavedKeys,
  resetsOf,
  saveDraft,
  stepOfKey,
  submitToApi,
  stagePhoto,
  stageAgreement,
  HEIC_MESSAGE,
  isHeicHeader,
  PhotoFieldError,
  type Backend,
  type UploadProgress,
  type FieldDef,
  type FormDefinition,
  type SubmitResult,
} from "@remonta/form-engine";
import type { WizardStatus } from "@/components/ui/form-wizard/FormWizardView";
import { browserStore, isOnline, waitUntilOnline } from "./adapters/browser";
import { readHeader } from "./adapters/readHeader";
import { shrinkImage } from "./adapters/shrinkImage";
import { xhrUploader } from "./adapters/xhrUploader";
import { previewKeyOf, thumbnailDataUrl } from "./photoPreview";
import { useOnlineStatus } from "./adapters/useOnlineStatus";
import { wizardResolver } from "./resolver";
import { useRecaptcha } from "./adapters/useRecaptcha";

type Values = Record<string, unknown>;

/** `onAccepted`: runs with the form's values once the api accepts them, before the page moves on (client-intake: the sign-up prefill). */
export function useFormWizard(def: FormDefinition, backend: Backend, onAccepted?: (values: Record<string, unknown>) => void) {
  const query = useSearchParams();
  const online = useOnlineStatus();
  const getCaptchaToken = useRecaptcha(backend.recaptchaSiteKey);
  const store = useMemo(() => browserStore(def.id), [def.id]);
  const neverSaved = useMemo(() => neverSavedKeys(def), [def]);
  const schema = useMemo(() => formSchemaFor(def), [def]);

  const form = useForm<Values>({
    // Plain-English messages where the contract names none (2026-10-14), the same wording as My Profile and the api.
    resolver: wizardResolver(schema) as never,
    mode: "all",
    reValidateMode: "onChange",
    criteriaMode: "all",
    shouldFocusError: true,
    defaultValues: defaultsOf(def),
  });

  const [step, setStep] = useState(0);
  const [showIntro, setShowIntro] = useState(!!def.intro);
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [status, setStatus] = useState<WizardStatus>({ kind: "idle" });
  const uploads = useRef(new Set<Promise<unknown>>());
  // One upload in flight per photo field: a new pick aborts the previous one (R6.8).
  const uploadControllers = useRef(new Map<string, AbortController>());
  useEffect(() => () => uploadControllers.current.forEach((c) => c.abort(new Error("form left"))), []);
  // Fields that want to know when another field loses focus (the email code's availability check).
  const blurListeners = useRef(new Map<string, Set<() => void>>());
  const fieldBlurred = useCallback((name: string) => blurListeners.current.get(name)?.forEach((cb) => cb()), []);
  const onFieldBlur = useCallback((name: string, cb: () => void) => {
    const set = blurListeners.current.get(name) ?? new Set();
    set.add(cb);
    blurListeners.current.set(name, set);
    return () => void set.delete(cb);
  }, []);

  // ---- progress kept on the device ------------------------------------------------
  useEffect(() => {
    const draft = loadDraft(store, def.id, neverSaved);
    if (!draft) return;
    form.reset({ ...defaultsOf(def), ...draft.values });
    setStep(Math.min(Math.max(draft.step, 0), def.steps.length - 1));
    setShowIntro(false);
  }, [def, store, neverSaved, form]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = form.watch(() => {
      clearTimeout(timer);
      timer = setTimeout(() => saveDraft(store, def.id, { step, values: form.getValues() }, neverSaved), 500);
    });
    return () => {
      clearTimeout(timer);
      sub.unsubscribe();
    };
  }, [form, store, def.id, step, neverSaved]);

  const retry = useMemo(
    () => ({
      isOnline,
      waitUntilOnline,
      onRetry: () => setStatus({ kind: "retrying" }),
      onOffline: () => setStatus({ kind: "waiting-for-connection" }),
    }),
    [],
  );

  // ---- values that no longer hold once another changes (an email verification) ------
  useEffect(() => {
    const rules = resetsOf(def);
    if (rules.length === 0) return;
    const sub = form.watch((values, { name }) => {
      for (const r of rules) if (name === r.when && values[r.reset] != null) form.setValue(r.reset, null, { shouldValidate: false });
    });
    return () => sub.unsubscribe();
  }, [form, def]);

  // ---- photo uploads ----------------------------------------------------------------
  /**
   * The uploader for a photo field (U3): shrink on the device, refuse a HEIC the
   * browser could not decode before any network call, then the engine's three steps
   * (ticket from apps/api, the file straight to storage with progress, confirm).
   * Alongside, a thumbnail of the same image is kept in the form (photoPreview.ts) so
   * the field can still show it after the step remounts or the page reloads; it is
   * set only once the upload succeeded, so a preview never exists without its id.
   */
  const uploaderFor = useCallback(
    (field: Extract<FieldDef, { kind: "photo" }>) => {
      return async (file: File, onProgress?: (p: UploadProgress) => void) => {
        uploadControllers.current.get(field.name)?.abort(new Error("replaced by a new pick"));
        const controller = new AbortController();
        uploadControllers.current.set(field.name, controller);
        const p = (async () => {
          onProgress?.("indeterminate");
          const shrunk = await shrinkImage(file);
          const header = await readHeader(shrunk);
          // Not decodable here and HEIC by its bytes: say so now, upload nothing (R7.2).
          if (shrunk === file && isHeicHeader(header)) {
            console.warn("[photo] heic-rejected");
            throw new PhotoFieldError(HEIC_MESSAGE);
          }
          const [id, preview] = await Promise.all([
            stagePhoto(def, backend, field, shrunk, header, { uploader: xhrUploader, onProgress, signal: controller.signal, retry }),
            thumbnailDataUrl(file),
          ]);
          form.setValue(previewKeyOf(field.name), preview, { shouldValidate: false, shouldDirty: true });
          return id;
        })();
        uploads.current.add(p);
        try {
          return await p;
        } finally {
          uploads.current.delete(p);
          if (uploadControllers.current.get(field.name) === controller) uploadControllers.current.delete(field.name);
        }
      };
    },
    [backend, def, retry, form],
  );

  /**
   * The signed agreement's upload (signup-abn-agreement U2): the PDF the step built, straight to storage by ticket
   * (the photo's loop, no confirm). Tracked like a photo, so the submit waits for one in flight.
   */
  const agreementUploaderFor = useCallback(
    (field: Extract<FieldDef, { kind: "agreement" }>) => async (pdf: File) => {
      const p = stageAgreement(def, backend, field, pdf, { uploader: xhrUploader, retry });
      uploads.current.add(p);
      try {
        return await p;
      } finally {
        uploads.current.delete(p);
      }
    },
    [backend, def, retry],
  );

  // ---- navigation ---------------------------------------------------------------------
  const scrollToError = () => setTimeout(() => document.querySelector("[aria-invalid='true'], .text-red-500")?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);

  /**
   * The submit validates every step. An error on a step other than the one shown
   * would be invisible (the button "does nothing"), so go to the first step that
   * has one and say why.
   */
  const showFirstInvalidStep = useCallback(
    (errors: Record<string, unknown>) => {
      const first = Math.min(...Object.keys(errors).map((k) => stepOfKey(def, k)));
      if (Number.isFinite(first) && first !== step) {
        setStep(first);
        setStepMessage("Please complete the highlighted fields on this step, then continue to the last step to finish.");
      }
      scrollToError();
    },
    [def, step],
  );

  const next = useCallback(async () => {
    setStepMessage(null);
    if (!(await form.trigger(keysOfStep(def, step), { shouldFocus: true }))) return scrollToError();
    setStep((s) => Math.min(s + 1, def.steps.length - 1));
  }, [form, def, step]);

  const back = useCallback(() => {
    setStepMessage(null);
    setStep((s) => Math.max(s - 1, 0));
  }, []);

  // ---- submit -------------------------------------------------------------------------
  const apply = useCallback(
    (result: SubmitResult, values: Record<string, unknown>) => {
      if (result.ok) {
        clearDraft(store, def.id);
        onAccepted?.(values);
        window.location.href = def.successRedirect;
        return;
      }
      if (result.kind === "invalid") {
        let first = def.steps.length - 1;
        for (const [key, messages] of Object.entries(result.fields)) {
          form.setError(key, { type: "server", message: messages[0] });
          first = Math.min(first, stepOfKey(def, key));
        }
        setStep(first);
        setStatus({ kind: "idle" });
        return scrollToError();
      }
      setStatus({ kind: "failed", message: result.message });
    },
    [form, def, store, onAccepted],
  );

  const submit = useCallback(
    () =>
      form.handleSubmit(
        async (values) => {
          if (uploads.current.size) {
            setStatus({ kind: "uploading" });
            await Promise.allSettled([...uploads.current]);
          }
          setStatus({ kind: "sending" });
          apply(await submitToApi(def, backend, values, { query, getCaptchaToken, retry }), values);
        },
        (errors) => showFirstInvalidStep(errors as Record<string, unknown>),
      )(),
    [form, backend, def, apply, query, getCaptchaToken, retry, showFirstInvalidStep],
  );

  return { form, step, showIntro, start: () => setShowIntro(false), stepMessage, status, online, next, back, submit, uploaderFor, agreementUploaderFor, backend, getCaptchaToken, retry, fieldBlurred, onFieldBlur };
}
