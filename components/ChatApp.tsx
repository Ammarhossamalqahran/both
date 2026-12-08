"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Columns2,
  KeyRound,
  Menu,
  Rows3,
  Settings2,
  Sparkles,
} from "lucide-react";
import AnswerCard from "./AnswerCard";
import Composer from "./Composer";
import Markdown from "./Markdown";
import ModelPicker from "./ModelPicker";
import SettingsPanel from "./SettingsPanel";
import Sidebar from "./Sidebar";
import { PROVIDERS, accepts, modelLabel } from "@/lib/providers";
import {
  defaultSettings,
  loadConversations,
  loadSettings,
  newConversation,
  saveConversations,
  saveSettings,
} from "@/lib/store";
import type {
  Answer,
  Attachment,
  ChatMessage,
  Conversation,
  PaneConfig,
  PaneId,
  Settings,
  Turn,
} from "@/lib/types";
import { cx, kindFromFile, titleFrom, uid } from "@/lib/utils";

const SUGGESTIONS = [
  "Explain quantum entanglement like I'm 12",
  "Write a polite follow-up email to a client who went quiet",
  "Review this Python function and find the bug",
  "Plan a 3-day trip to Istanbul on a budget",
];

function blankAnswer(pane: PaneConfig): Answer {
  return { text: "", status: "idle", provider: pane.provider, model: pane.model };
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

async function toAttachment(file: File): Promise<Attachment> {
  const kind = kindFromFile(file);
  const base: Attachment = {
    id: uid(),
    name: file.name || `file-${Date.now()}`,
    mime: file.type || "application/octet-stream",
    size: file.size,
    kind,
  };
  if (kind === "text") {
    const text = await file.text();
    return { ...base, text: text.slice(0, 120000), dataUrl: await fileToDataUrl(file) };
  }
  return { ...base, dataUrl: await fileToDataUrl(file) };
}

export default function ChatApp() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [convos, setConvos] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<"split" | "thread">("split");
  const [hydrated, setHydrated] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [recordingMs, setRecordingMs] = useState<number | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [panesOpen, setPanesOpen] = useState(false);
  const [toasts, setToasts] = useState<{ id: string; text: string }[]>([]);

  const settingsRef = useRef(settings);
  const activeIdRef = useRef<string | null>(null);
  const abortRef = useRef<Record<string, AbortController>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRef = useRef(false);
  const recognitionRef = useRef<any>(null);
  const dictationBaseRef = useRef("");
  const dictationFinalRef = useRef("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const draftRef = useRef(draft);

  settingsRef.current = settings;
  activeIdRef.current = activeId;
  draftRef.current = draft;

  const active = useMemo(
    () => convos.find((convo) => convo.id === activeId) ?? null,
    [convos, activeId],
  );
  const panes = active?.panes ?? settings.panes;

  useEffect(() => {
    const storedSettings = loadSettings();
    setSettings(storedSettings);
    const stored = loadConversations();
    if (stored.length) {
      setConvos(stored);
      setActiveId(stored[0].id);
    } else {
      const fresh = newConversation(storedSettings.panes);
      setConvos([fresh]);
      setActiveId(fresh.id);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveSettings(settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (hydrated) saveConversations(convos);
  }, [convos, hydrated]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (recorderRef.current?.state === "recording") {
        setRecordingMs((value) => (value === null ? null : value + 200));
      }
    }, 200);
    return () => window.clearInterval(interval);
  }, []);

  const pushToast = useCallback((text: string) => {
    const id = uid();
    setToasts((prev) => [...prev, { id, text }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 5200);
  }, []);

  const updateActive = useCallback((mutate: (convo: Conversation) => Conversation) => {
    setConvos((prev) =>
      prev.map((convo) => (convo.id === activeIdRef.current ? mutate(convo) : convo)),
    );
  }, []);

  const updateAnswer = useCallback(
    (turnId: string, paneId: PaneId, patch: (answer: Answer) => Answer) => {
      updateActive((convo) => ({
        ...convo,
        updatedAt: Date.now(),
        turns: convo.turns.map((turn) =>
          turn.id === turnId
            ? { ...turn, answers: { ...turn.answers, [paneId]: patch(turn.answers[paneId]) } }
            : turn,
        ),
      }));
    },
    [updateActive],
  );

  const maybeScroll = useCallback(() => {
    const node = scrollRef.current;
    if (!node || !atBottomRef.current) return;
    node.scrollTop = node.scrollHeight;
  }, []);

  useEffect(() => {
    maybeScroll();
  }, [active?.turns, maybeScroll]);

  const runPane = useCallback(
    async (
      turnId: string,
      paneId: PaneId,
      pane: PaneConfig,
      turnsBefore: Turn[],
      currentTurn: Turn,
    ) => {
      const key = settingsRef.current.keys[pane.provider]?.trim();
      if (!key) {
        updateAnswer(turnId, paneId, (answer) => ({
          ...answer,
          status: "error",
          error:
            pane.provider === "custom"
              ? "No API key for this custom endpoint. Add one in Settings, then send again."
              : `Add your ${PROVIDERS[pane.provider].name} API key in Settings to use this pane.`,
        }));
        return;
      }
      if (pane.provider === "custom" && !pane.baseUrl?.trim()) {
        updateAnswer(turnId, paneId, (answer) => ({
          ...answer,
          status: "error",
          error: "This pane is set to a custom endpoint. Open its model picker and add a base URL.",
        }));
        return;
      }

      const messages: ChatMessage[] = [];
      for (const turn of turnsBefore) {
        messages.push({ role: "user", text: turn.text, attachments: turn.attachments });
        const previous = turn.answers[paneId];
        if (previous?.text) {
          messages.push({ role: "assistant", text: previous.text, attachments: [] });
        }
      }
      messages.push({ role: "user", text: currentTurn.text, attachments: currentTurn.attachments });

      const controller = new AbortController();
      abortRef.current[`${turnId}:${paneId}`] = controller;
      const started = performance.now();

      updateAnswer(turnId, paneId, (answer) => ({
        ...answer,
        status: "streaming",
        text: "",
        error: undefined,
        ms: undefined,
        provider: pane.provider,
        model: pane.model,
      }));

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            provider: pane.provider,
            model: pane.model,
            apiKey: key,
            system: settingsRef.current.systemPrompt,
            baseUrl: pane.baseUrl,
            messages,
          }),
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
          throw new Error(payload.error || `HTTP ${response.status}`);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error("No response stream.");
        const decoder = new TextDecoder();
        let buffer = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index = buffer.indexOf("\n\n");
          while (index >= 0) {
            const raw = buffer.slice(0, index);
            buffer = buffer.slice(index + 2);
            for (const line of raw.split("\n")) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload) continue;
              let event: { type?: string; text?: string; message?: string } | null = null;
              try {
                event = JSON.parse(payload);
              } catch {
                continue;
              }
              if (event?.type === "delta" && event.text) {
                const chunk = event.text;
                updateAnswer(turnId, paneId, (answer) => ({
                  ...answer,
                  text: answer.text + chunk,
                }));
              } else if (event?.type === "error") {
                throw new Error(event.message || "The provider returned an error.");
              }
            }
            index = buffer.indexOf("\n\n");
          }
        }

        updateAnswer(turnId, paneId, (answer) => ({
          ...answer,
          status: "done",
          ms: Math.round(performance.now() - started),
        }));
      } catch (error) {
        const aborted = (error as Error)?.name === "AbortError";
        updateAnswer(turnId, paneId, (answer) => ({
          ...answer,
          status: aborted ? "stopped" : "error",
          error: aborted ? undefined : (error as Error)?.message || "Request failed.",
          ms: Math.round(performance.now() - started),
        }));
      } finally {
        delete abortRef.current[`${turnId}:${paneId}`];
      }
    },
    [updateAnswer],
  );

  const send = useCallback(async () => {
    const convo = active;
    if (!convo) return;
    const text = draft.trim();
    if (!text && attachments.length === 0) return;

    const turnId = uid();
    const newTurn: Turn = {
      id: turnId,
      text,
      attachments,
      createdAt: Date.now(),
      answers: { a: blankAnswer(convo.panes[0]), b: blankAnswer(convo.panes[1]) },
    };
    const turnsBefore = convo.turns;

    updateActive((current) => ({
      ...current,
      title: current.title === "New chat" && text ? titleFrom(text) : current.title,
      turns: [...current.turns, newTurn],
      updatedAt: Date.now(),
    }));

    setDraft("");
    setAttachments([]);
    atBottomRef.current = true;

    await Promise.all([
      runPane(turnId, "a", convo.panes[0], turnsBefore, newTurn),
      runPane(turnId, "b", convo.panes[1], turnsBefore, newTurn),
    ]);
  }, [active, attachments, draft, runPane, updateActive]);

  const stopAll = useCallback(() => {
    Object.values(abortRef.current).forEach((controller) => controller.abort());
  }, []);

  const regenerate = useCallback(
    (turnIndex: number, paneId: PaneId) => {
      const convo = active;
      if (!convo) return;
      const turn = convo.turns[turnIndex];
      if (!turn) return;
      const pane = paneId === "a" ? convo.panes[0] : convo.panes[1];
      const turnsBefore = convo.turns.slice(0, turnIndex);
      void runPane(turn.id, paneId, pane, turnsBefore, turn);
    },
    [active, runPane],
  );

  const busy = useMemo(
    () =>
      Boolean(
        active?.turns.some(
          (turn) => turn.answers.a.status === "streaming" || turn.answers.b.status === "streaming",
        ),
      ),
    [active],
  );

  const setPane = useCallback(
    (index: 0 | 1, config: PaneConfig) => {
      updateActive((convo) => {
        const nextPanes: [PaneConfig, PaneConfig] = [convo.panes[0], convo.panes[1]];
        nextPanes[index] = config;
        return { ...convo, panes: nextPanes };
      });
      setSettings((prev) => {
        const nextPanes: [PaneConfig, PaneConfig] = [prev.panes[0], prev.panes[1]];
        nextPanes[index] = config;
        return { ...prev, panes: nextPanes };
      });
    },
    [updateActive],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      const accepted: Attachment[] = [];
      for (const file of files) {
        if (file.size > 24 * 1024 * 1024) {
          pushToast(`${file.name} is over 24 MB, so it was skipped.`);
          continue;
        }
        try {
          accepted.push(await toAttachment(file));
        } catch {
          pushToast(`Could not read ${file.name}.`);
        }
      }
      if (accepted.length) setAttachments((prev) => [...prev, ...accepted]);
    },
    [pushToast],
  );

  const transcriptionProvider = useCallback((): keyof Settings["keys"] | null => {
    const order: (keyof Settings["keys"])[] = [
      panes[0].provider,
      panes[1].provider,
      "openai",
      "google",
    ];
    const seen = new Set<string>();
    for (const provider of order) {
      if (seen.has(provider)) continue;
      seen.add(provider);
      if (PROVIDERS[provider].caps.audioApi && settingsRef.current.keys[provider]?.trim()) {
        return provider;
      }
    }
    return null;
  }, [panes]);

  const resolvedVoiceMode = useCallback((): "ai" | "browser" => {
    const mode = settingsRef.current.voiceMode;
    if (mode === "browser") return "browser";
    if (mode === "ai") return "ai";
    if (transcriptionProvider()) return "ai";
    const hasSpeech =
      typeof window !== "undefined" &&
      Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    return hasSpeech ? "browser" : "ai";
  }, [transcriptionProvider]);

  const handleRecordedAudio = useCallback(
    async (blob: Blob) => {
      const file = new File([blob], `voice-note-${Date.now()}.webm`, {
        type: blob.type || "audio/webm",
      });
      const provider = transcriptionProvider();

      if (!provider) {
        try {
          const voiceAttachment = await toAttachment(file);
          setAttachments((prev) => [...prev, voiceAttachment]);
        } catch {
          /* ignore */
        }
        pushToast(
          "No transcription key. The voice note is attached, and Gemini can listen to it directly. Add an OpenAI or Google key to get a transcript.",
        );
        return;
      }

      setTranscribing(true);
      try {
        const form = new FormData();
        form.append("file", file);
        form.append("provider", provider);
        form.append("apiKey", settingsRef.current.keys[provider]);
        const response = await fetch("/api/transcribe", { method: "POST", body: form });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Transcription failed.");
        const text = String(payload.text || "").trim();
        if (text) {
          setDraft((prev) => (prev.trim() ? `${prev.trimEnd()} ${text}` : text));
        } else {
          pushToast("That recording had no speech in it.");
        }
        const voiceAttachment = await toAttachment(file);
        setAttachments((prev) => [...prev, voiceAttachment]);
      } catch (error) {
        pushToast((error as Error).message || "Transcription failed.");
      } finally {
        setTranscribing(false);
      }
    },
    [pushToast, transcriptionProvider],
  );

  const startDictation = useCallback(() => {
    const Ctor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) {
      pushToast("This browser has no speech recognition. Chrome works, or add an OpenAI or Google key.");
      return;
    }
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";
    dictationBaseRef.current = draftRef.current.trim();
    dictationFinalRef.current = "";

    recognition.onresult = (event: any) => {
      let final = "";
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) final += result[0].transcript;
        else interim += result[0].transcript;
      }
      dictationFinalRef.current += final;
      const base = dictationBaseRef.current;
      const spoken = `${dictationFinalRef.current}${interim}`.trim();
      setDraft(base ? `${base} ${spoken}`.trim() : spoken);
    };
    recognition.onerror = () => {
      setDictating(false);
      pushToast("Dictation stopped. Check the microphone permission.");
    };
    recognition.onend = () => setDictating(false);

    try {
      recognition.start();
      recognitionRef.current = recognition;
      setDictating(true);
    } catch {
      pushToast("Could not start dictation.");
    }
  }, [pushToast]);

  const stopDictation = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    setDictating(false);
  }, []);

  const startRecording = useCallback(async () => {
    if (resolvedVoiceMode() === "browser") {
      startDictation();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      cancelRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecordingMs(null);
        if (cancelRef.current) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size > 800) void handleRecordedAudio(blob);
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecordingMs(0);
    } catch {
      pushToast("Microphone blocked. Allow mic access in the browser to record.");
    }
  }, [handleRecordedAudio, pushToast, resolvedVoiceMode, startDictation]);

  const stopRecording = useCallback(() => {
    cancelRef.current = false;
    recorderRef.current?.stop();
    recorderRef.current = null;
  }, []);

  const cancelRecording = useCallback(() => {
    cancelRef.current = true;
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecordingMs(null);
  }, []);

  const newChat = useCallback(() => {
    const fresh = newConversation(settingsRef.current.panes);
    setConvos((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setSidebarOpen(false);
    setDraft("");
    setAttachments([]);
  }, []);

  const deleteChat = useCallback(
    (id: string) => {
      setConvos((prev) => {
        const next = prev.filter((convo) => convo.id !== id);
        if (id === activeIdRef.current) {
          if (next.length) setActiveId(next[0].id);
          else {
            const fresh = newConversation(settingsRef.current.panes);
            setActiveId(fresh.id);
            return [fresh];
          }
        }
        return next;
      });
    },
    [],
  );

  const skippedFor = useCallback(
    (turn: Turn, provider: PaneConfig["provider"]) =>
      turn.attachments
        .filter((attachment) => attachment.kind !== "text" && !accepts(provider, attachment.kind))
        .map((attachment) => attachment.name),
    [],
  );

  const unsupportedNote = useMemo(() => {
    if (!attachments.length) return "";
    const parts: string[] = [];
    for (const pane of panes) {
      const blocked = attachments.filter(
        (attachment) => attachment.kind !== "text" && !accepts(pane.provider, attachment.kind),
      );
      if (blocked.length) {
        parts.push(
          `${PROVIDERS[pane.provider].short} can't read ${blocked
            .map((attachment) => attachment.name)
            .join(", ")}`,
        );
      }
    }
    return parts.length ? `${parts.join(" · ")}. Those files still go to the other pane.` : "";
  }, [attachments, panes]);

  const hasAnyKey = Boolean(
    settings.keys.openai || settings.keys.anthropic || settings.keys.google,
  );

  const noKeys = hydrated && !hasAnyKey;

  return (
    <div className="flex h-dvh overflow-hidden bg-ink-950">
      <Sidebar
        convos={convos}
        activeId={activeId}
        open={sidebarOpen}
        onSelect={(id) => {
          setActiveId(id);
          setSidebarOpen(false);
        }}
        onNew={newChat}
        onDelete={deleteChat}
        onOpenSettings={() => {
          setSettingsOpen(true);
          setSidebarOpen(false);
        }}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="app-glow pointer-events-none absolute inset-x-0 top-0 h-[220px]" />

        <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 sm:px-5">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[13.5px] font-medium text-chalk">
              {active?.title || "New chat"}
            </h1>
          </div>

          <div className="flex items-center gap-0.5 rounded-xl border border-line bg-ink-850/60 p-0.5">
            <button
              type="button"
              onClick={() => setView("split")}
              className={cx(
                "flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[11.5px] transition",
                view === "split" ? "bg-ink-750 text-chalk" : "text-mist hover:text-chalk",
              )}
            >
              <Columns2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Split</span>
            </button>
            <button
              type="button"
              onClick={() => setView("thread")}
              className={cx(
                "flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[11.5px] transition",
                view === "thread" ? "bg-ink-750 text-chalk" : "text-mist hover:text-chalk",
              )}
            >
              <Rows3 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Thread</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk"
            aria-label="Settings"
          >
            <Settings2 className="h-4.5 w-4.5" />
          </button>
        </header>

        <div className="relative z-10 shrink-0 border-b border-line bg-ink-950/60 px-3 py-2 backdrop-blur-xl sm:px-5">
          <div className="mx-auto w-full max-w-5xl">
            <div className="hidden gap-3 sm:grid sm:grid-cols-2">
              <ModelPicker
                label="Left"
                config={panes[0]}
                onChange={(next) => setPane(0, next)}
              />
              <ModelPicker
                label="Right"
                config={panes[1]}
                onChange={(next) => setPane(1, next)}
              />
            </div>
            <button
              type="button"
              onClick={() => setPanesOpen((value) => !value)}
              className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-line bg-ink-850/70 px-2.5 text-[12px] text-chalk sm:hidden"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: PROVIDERS[panes[0].provider].accent }}
                />
                <span className="truncate">{modelLabel(panes[0].provider, panes[0].model)}</span>
                <span className="text-mist-dim">vs</span>
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: PROVIDERS[panes[1].provider].accent }}
                />
                <span className="truncate">{modelLabel(panes[1].provider, panes[1].model)}</span>
              </span>
              <span className="shrink-0 text-[11px] text-mist-dim">change</span>
            </button>
            {panesOpen && (
              <div className="mt-2 space-y-2 sm:hidden">
                <ModelPicker label="Left" config={panes[0]} onChange={(next) => setPane(0, next)} />
                <ModelPicker label="Right" config={panes[1]} onChange={(next) => setPane(1, next)} />
              </div>
            )}
          </div>
        </div>

        <div
          id="conversation"
          ref={scrollRef}
          onScroll={(event) => {
            const node = event.currentTarget;
            atBottomRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 140;
          }}
          className="relative flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="mx-auto w-full max-w-5xl px-3 py-5 sm:px-5">
            {noKeys && (
              <div className="mb-5 flex items-start gap-3 rounded-2xl border border-line-strong bg-ink-850/70 p-3.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ink-800 text-mist">
                  <KeyRound className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-chalk">Add an API key to start</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-mist">
                    Both calls the provider you choose, from your own key. Keys are saved in this
                    browser only.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="shrink-0 rounded-lg bg-chalk px-2.5 py-1.5 text-[12px] font-medium text-ink-950"
                >
                  Open settings
                </button>
              </div>
            )}

            {(!active || active.turns.length === 0) && (
              <div className="flex flex-col items-center justify-center py-10 text-center sm:py-16">
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-ink-850/80">
                  <Sparkles className="h-5 w-5 text-mist" />
                </span>
                <h2 className="text-[22px] font-semibold tracking-tight text-chalk sm:text-[26px]">
                  One message. Two minds.
                </h2>
                <p className="mt-2 max-w-[420px] text-[13px] leading-relaxed text-mist">
                  Type once and both models answer side by side. Voice notes, images, video and
                  files all go in the same box.
                </p>

                <div className="mt-6 flex w-full max-w-[520px] flex-col gap-2 sm:flex-row">
                  {panes.map((pane) => (
                    <div
                      key={`${pane.provider}-${pane.model}`}
                      className="flex-1 rounded-xl border border-line bg-ink-850/50 p-3 text-left"
                    >
                      <div className="flex items-center gap-1.5 text-[11.5px] text-mist">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: PROVIDERS[pane.provider].accent }}
                        />
                        {PROVIDERS[pane.provider].name}
                      </div>
                      <p className="mt-1 truncate text-[13px] text-chalk">
                        {modelLabel(pane.provider, pane.model)}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setDraft(suggestion)}
                      className="rounded-full border border-line bg-ink-850/50 px-3 py-1.5 text-[11.5px] text-mist transition hover:border-line-strong hover:text-chalk"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {active && active.turns.length > 0 && view === "split" && (
              <div className="space-y-6">
                {active.turns.map((turn, turnIndex) => (
                  <div key={turn.id} className="space-y-2.5">
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md border border-line bg-ink-800/80 px-3.5 py-2.5">
                        {turn.text && (
                          <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-chalk">
                            {turn.text}
                          </p>
                        )}
                        {turn.attachments.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {turn.attachments.map((attachment) => (
                              <span
                                key={attachment.id}
                                className="rounded-md border border-line bg-ink-850 px-1.5 py-0.5 text-[10.5px] text-mist"
                              >
                                {attachment.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-2.5 lg:grid-cols-2">
                      {(["a", "b"] as PaneId[]).map((paneId) => (
                        <AnswerCard
                          key={paneId}
                          answer={turn.answers[paneId]}
                          config={paneId === "a" ? active.panes[0] : active.panes[1]}
                          skipped={skippedFor(turn, turn.answers[paneId].provider)}
                          onRegenerate={() => regenerate(turnIndex, paneId)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {active && active.turns.length > 0 && view === "thread" && (
              <div className="space-y-5">
                {active.turns.map((turn, turnIndex) => (
                  <div key={turn.id} className="space-y-2.5">
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md border border-line bg-ink-800/80 px-3.5 py-2.5">
                        {turn.text && (
                          <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-chalk">
                            {turn.text}
                          </p>
                        )}
                        {turn.attachments.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {turn.attachments.map((attachment) => (
                              <span
                                key={attachment.id}
                                className="rounded-md border border-line bg-ink-850 px-1.5 py-0.5 text-[10.5px] text-mist"
                              >
                                {attachment.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {(["a", "b"] as PaneId[]).map((paneId) => {
                      const answer = turn.answers[paneId];
                      const pane = paneId === "a" ? active.panes[0] : active.panes[1];
                      const meta = PROVIDERS[answer.provider] ?? PROVIDERS[pane.provider];
                      return (
                        <div key={paneId} className="fade-up flex gap-2.5">
                          <span
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ background: meta.accent }}
                          />
                          <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-line bg-ink-850/45 px-3.5 py-2.5">
                            <div className="mb-1 flex items-center gap-2">
                              <span className="text-[11px] text-mist">
                                {meta.name} · {modelLabel(answer.provider, answer.model)}
                              </span>
                              {answer.ms && (
                                <span className="font-mono text-[10px] text-mist-dim">
                                  {(answer.ms / 1000).toFixed(1)}s
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => regenerate(turnIndex, paneId)}
                                className="ml-auto text-[10.5px] text-mist-dim transition hover:text-chalk"
                              >
                                regenerate
                              </button>
                            </div>
                            {answer.status === "error" ? (
                              <p className="text-[12.5px] leading-relaxed text-amber-200/90">
                                {answer.error}
                              </p>
                            ) : answer.text ? (
                              <div className={cx(answer.status === "streaming" && "caret")}>
                                <Markdown text={answer.text} />
                              </div>
                            ) : (
                              <p className="text-[12.5px] text-mist-dim">
                                {answer.status === "streaming" ? "Thinking..." : "No answer yet."}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="relative z-10 shrink-0 border-t border-line bg-ink-950/85 backdrop-blur-xl">
          <Composer
            draft={draft}
            setDraft={setDraft}
            attachments={attachments}
            onAddFiles={(files) => void addFiles(files)}
            onRemoveAttachment={(id) =>
              setAttachments((prev) => prev.filter((attachment) => attachment.id !== id))
            }
            onSend={() => void send()}
            onStop={stopAll}
            busy={busy}
            recordingMs={recordingMs}
            onStartRecording={() => void startRecording()}
            onStopRecording={stopRecording}
            onCancelRecording={cancelRecording}
            transcribing={transcribing}
            dictating={dictating}
            onToggleDictation={() => (dictating ? stopDictation() : startDictation())}
            note={unsupportedNote}
          />
        </div>
      </main>

      <SettingsPanel
        open={settingsOpen}
        settings={settings}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
        onClearAll={() => {
          window.localStorage.removeItem("both:conversations:v1");
          window.localStorage.removeItem("both:settings:v1");
          setSettings(defaultSettings);
          const fresh = newConversation(defaultSettings.panes);
          setConvos([fresh]);
          setActiveId(fresh.id);
          setSettingsOpen(false);
        }}
      />

      <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-1.5">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="fade-up rounded-xl border border-line-strong bg-ink-800/95 px-3 py-2 text-[12px] leading-snug text-chalk shadow-xl backdrop-blur"
          >
            {toast.text}
          </div>
        ))}
      </div>
    </div>
  );
}
