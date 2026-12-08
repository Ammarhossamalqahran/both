"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ProviderId, Settings } from "./types";

function audioProvider(keys: Settings["keys"]): ProviderId | null {
  if (keys.openai?.trim()) return "openai";
  if (keys.google?.trim()) return "google";
  return null;
}

export function useVoice({
  settings,
  onRecording,
  onTranscript,
}: {
  settings: Settings;
  onRecording: (file: File, transcript: string) => void;
  onTranscript: (text: string) => void;
}) {
  const [recordingMs, setRecordingMs] = useState<number | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [note, setNote] = useState("");

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRecording = useCallback(async () => {
    setNote("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setNote("This browser cannot record audio.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      cancelledRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        chunksRef.current = [];
        if (cancelledRef.current || !blob.size) return;

        const file = new File([blob], `voice-note-${Date.now()}.webm`, {
          type: blob.type || "audio/webm",
        });
        const current = settingsRef.current;
        const provider = audioProvider(current.keys);

        if (current.voiceMode === "browser") {
          onRecording(file, "");
          setNote("Voice note attached. Browser mode keeps the audio but does not transcribe it.");
          return;
        }
        if (!provider) {
          onRecording(file, "");
          setNote("No OpenAI or Google key, so the voice note is attached without a transcript.");
          return;
        }

        setTranscribing(true);
        try {
          const form = new FormData();
          form.append("file", file, file.name);
          form.append("provider", provider);
          form.append("apiKey", current.keys[provider]);
          const response = await fetch("/api/transcribe", { method: "POST", body: form });
          const payload = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
          if (!response.ok) throw new Error(payload.error || `Transcription failed (${response.status})`);
          const text = (payload.text || "").trim();
          onRecording(file, text);
          if (!text) setNote("No speech found in that recording. The audio is still attached.");
        } catch (error) {
          onRecording(file, "");
          setNote(
            `${error instanceof Error ? error.message : "Transcription failed"}. The audio is attached, so a model that hears audio can still use it.`,
          );
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      recorderRef.current = recorder;
      startedRef.current = Date.now();
      setRecordingMs(0);
      timerRef.current = window.setInterval(() => setRecordingMs(Date.now() - startedRef.current), 200);
    } catch {
      setNote("Microphone permission was refused, so nothing was recorded.");
    }
  }, [onRecording]);

  const stopRecording = useCallback(() => {
    clearTimer();
    setRecordingMs(null);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    recorderRef.current = null;
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    clearTimer();
    setRecordingMs(null);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    recorderRef.current = null;
  }, []);

  const toggleDictation = useCallback(() => {
    if (dictating) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setDictating(false);
      return;
    }
    const globalWindow = window as unknown as {
      SpeechRecognition?: new () => unknown;
      webkitSpeechRecognition?: new () => unknown;
    };
    const Recognition = globalWindow.SpeechRecognition || globalWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setNote("This browser has no speech recognition. Chrome and Edge can dictate.");
      return;
    }
    const recognition = new Recognition() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      start: () => void;
      stop: () => void;
      onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
    };
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";
    recognition.onresult = (event) => {
      let finalText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0].transcript;
      }
      if (finalText.trim()) onTranscript(finalText.trim());
    };
    recognition.onerror = () => setDictating(false);
    recognition.onend = () => setDictating(false);
    recognition.start();
    recognitionRef.current = recognition;
    setDictating(true);
  }, [dictating, onTranscript]);

  useEffect(
    () => () => {
      clearTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      recognitionRef.current?.stop();
    },
    [],
  );

  return {
    recordingMs,
    transcribing,
    dictating,
    note,
    setNote,
    startRecording,
    stopRecording,
    cancelRecording,
    toggleDictation,
  };
}
