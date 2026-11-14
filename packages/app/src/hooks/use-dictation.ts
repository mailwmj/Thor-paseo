import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { generateMessageId } from "@/types/stream";
import type {
  DictationStatus,
  UseDictationOptions,
  UseDictationResult,
} from "./use-dictation.shared";

function joinSegment(previous: string, next: string): string {
  if (!previous) return next;
  const cjk = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/u;
  return `${previous}${cjk.test(previous.slice(-1)) || cjk.test(next.slice(0, 1)) ? "" : " "}${next}`;
}

type SpeechNative = typeof import("@/dual-screen/native");
let speechNativePromise: Promise<SpeechNative> | undefined;

function loadSpeechNative(): Promise<SpeechNative> {
  speechNativePromise ??= import("../dual-screen/native");
  return speechNativePromise;
}

function speechErrorKey(code: string): string {
  switch (code) {
    case "missing-key":
      return "message.speech.missingLingKey";
    case "invalid-key":
      return "message.speech.invalidLingKey";
    case "permission-denied":
      return "message.speech.permissionDenied";
    case "no-speech":
      return "message.speech.noSpeech";
    case "network":
      return "message.speech.network";
    default:
      return "message.speech.unavailable";
  }
}

/** Android records and sends each speech segment directly to Ling. */
export function useDictation(options: UseDictationOptions): UseDictationResult {
  const { t } = useTranslation();
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const [isRecording, setRecording] = useState(false);
  const [isProcessing, setProcessing] = useState(false);
  const [partialTranscript, setPartial] = useState("");
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<DictationStatus>("idle");
  const state = useRef({
    active: false,
    starting: false,
    stopping: false,
    failed: false,
    text: "",
  });
  const isRecordingActive = useCallback(() => state.current.active && !state.current.stopping, []);
  useEffect(() => {
    let disposed = false;
    let unsubscribe = () => {};
    void loadSpeechNative().then(({ subscribeSpeech }) => {
      if (disposed) return undefined;
      unsubscribe = subscribeSpeech({
        onPartial: ({ text }) => {
          const s = state.current;
          if (!s.active) return;
          const partial = joinSegment(s.text, text);
          setPartial(partial);
          optionsRef.current.onPartialTranscript?.(partial, { requestId: generateMessageId() });
        },
        onResult: ({ text }) => {
          const s = state.current;
          if (!s.active) return;
          s.text = joinSegment(s.text, text);
          setPartial(s.text);
          optionsRef.current.onPartialTranscript?.(s.text, { requestId: generateMessageId() });
        },
        onError: ({ code }) => {
          const s = state.current;
          if (!s.active || code === "interrupted") return;
          s.failed = true;
          const err = new Error(t(speechErrorKey(code)));
          setError(err.message);
          optionsRef.current.onError?.(err);
        },
        onEnd: () => {
          const s = state.current;
          if (!s.active) return;
          const text = s.text.trim();
          const shouldDeliver = s.stopping && !s.failed;
          s.active = false;
          s.stopping = false;
          setRecording(false);
          setProcessing(false);
          setStatus("idle");
          setDuration(0);
          setPartial("");
          if (shouldDeliver && text)
            optionsRef.current.onTranscript(text, { requestId: generateMessageId() });
        },
      });
      return unsubscribe;
    });
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [t]);
  useEffect(() => {
    if (!isRecording || !options.enableDuration) return;
    const timer = setInterval(() => setDuration((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [isRecording, options.enableDuration]);
  useEffect(
    () => () => {
      if (state.current.active) {
        state.current.active = false;
        void loadSpeechNative().then(({ cancelSpeech }) => cancelSpeech());
      }
    },
    [],
  );
  const startDictation = useCallback(async () => {
    const s = state.current;
    if (s.active || s.starting || optionsRef.current.canStart?.() === false) return;
    const nativePromise = loadSpeechNative();
    s.active = true;
    s.starting = true;
    s.stopping = false;
    s.failed = false;
    s.text = "";
    setError(null);
    setPartial("");
    setDuration(0);
    setRecording(true);
    setStatus("recording");
    const native = await nativePromise;
    if (!native.isSpeechSupported()) {
      s.active = false;
      s.starting = false;
      setRecording(false);
      setStatus("idle");
      const err = new Error(t("message.speech.unavailable"));
      setError(err.message);
      optionsRef.current.onError?.(err);
      return;
    }
    try {
      const started = await native.startSpeech({ scope: "composer" });
      if (!started && s.active) {
        s.active = false;
        setRecording(false);
        setProcessing(false);
        setStatus("idle");
        if (!s.failed) {
          const err = new Error(t("message.speech.unavailable"));
          setError(err.message);
          optionsRef.current.onError?.(err);
        }
      } else if (started && s.stopping) native.stopSpeech();
      else if (started && s.active && Platform.OS === "android") {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } catch {
      if (s.active) {
        s.active = false;
        setRecording(false);
        setProcessing(false);
        setStatus("idle");
        const err = new Error(t("message.speech.unavailable"));
        setError(err.message);
        optionsRef.current.onError?.(err);
      }
    } finally {
      s.starting = false;
    }
  }, [t]);
  const cancelDictation = useCallback(async () => {
    const s = state.current;
    if (!s.active) return;
    s.active = false;
    void loadSpeechNative().then(({ cancelSpeech }) => cancelSpeech());
    setRecording(false);
    setProcessing(false);
    setStatus("idle");
    setPartial("");
    setDuration(0);
  }, []);
  const confirmDictation = useCallback(async () => {
    const s = state.current;
    if (!s.active || s.stopping || optionsRef.current.canConfirm?.() === false) return;
    s.stopping = true;
    setRecording(false);
    setProcessing(true);
    setStatus("uploading");
    if (!s.starting) {
      const native = await loadSpeechNative();
      native.stopSpeech();
    }
  }, []);
  const reset = useCallback(() => {
    void cancelDictation();
    setError(null);
  }, [cancelDictation]);
  return {
    isRecording,
    isRecordingActive,
    isProcessing,
    partialTranscript,
    volume: 0,
    duration,
    error,
    status,
    startDictation,
    cancelDictation,
    confirmDictation,
    retryFailedDictation: async () => {},
    discardFailedDictation: reset,
    reset,
  };
}
export type {
  DictationStatus,
  UseDictationOptions,
  UseDictationResult,
} from "./use-dictation.shared";
