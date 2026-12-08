"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, ListChecks, Loader2, Menu, Settings2, Sparkles, Users, X } from "lucide-react";
import Composer from "./Composer";
import ParticipantRail from "./ParticipantRail";
import SettingsPanel from "./SettingsPanel";
import Sidebar from "./Sidebar";
import ThreadMessageView, { RoundDivider } from "./ThreadMessageView";
import { demoConversation } from "@/lib/demo";
import { bareAddress, emailBriefing, emailSubject, stripQuoted, threadToken } from "@/lib/email";
import {
  discussionPrompt,
  extractJson,
  initials,
  openingPrompt,
  planPrompt,
  planReviewPrompt,
  planToText,
  renderThread,
  resolveMentions,
} from "@/lib/group";
import { PROVIDERS, accepts } from "@/lib/providers";
import {
  defaultSettings,
  loadConversations,
  loadSettings,
  newConversation,
  newParticipant,
  saveConversations,
  saveSettings,
} from "@/lib/store";
import type {
  Attachment,
  Conversation,
  Participant,
  PlanOption,
  PlanReview,
  PlanTask,
  Settings,
  ThreadMessage,
} from "@/lib/types";
import { kindFromFile, titleFrom, uid } from "@/lib/utils";
import { useInstall } from "@/lib/useInstall";
import { useVoice } from "@/lib/useVoice";

const SUGGESTIONS = [
  "Split this into three tasks and argue about the order",
  "Review my plan and tell me what breaks first",
  "Write the pitch, then critique each other's version",
  "Pick a stack for a 3-day event site",
];

const MAX_FILE_BYTES = 24 * 1024 * 1024;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

type Stage = { label: string; round: number; total: number };

type EmailStatusView = {
  inbound: string;
  from: string;
  canSend: boolean;
  keySource: "browser" | "server" | "none";
  error?: string;
  checked: boolean;
};

export default function ChatApp() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [convos, setConvos] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [reviewingPlan, setReviewingPlan] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);
  const [emailStatus, setEmailStatus] = useState<EmailStatusView>({
    inbound: "",
    from: "",
    canSend: false,
    keySource: "none",
    checked: false,
  });

  const convoRef = useRef<Conversation | null>(null);
  const settingsRef = useRef(settings);
  const busyRef = useRef(false);
  const stopRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const runRef = useRef<Promise<void> | null>(null);
  const planAfterSendRef = useRef(false);
  const emailStatusRef = useRef<EmailStatusView>(emailStatus);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { canInstall, installed, install } = useInstall();

  const convo = useMemo(() => convos.find((item) => item.id === activeId) ?? null, [convos, activeId]);

  useEffect(() => {
    setSettings(loadSettings());
    setConvos(loadConversations());
    setReady(true);
  }, []);

  useEffect(() => {
    convoRef.current = convo;
  }, [convo]);

  useEffect(() => {
    settingsRef.current = settings;
    if (ready) saveSettings(settings);
  }, [settings, ready]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    emailStatusRef.current = emailStatus;
  }, [emailStatus]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/email/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            agentKey: settings.agentmail.key,
            inbox: settings.agentmail.inbox,
            key: settings.resend.key,
            from: settings.resend.from,
            address: settings.resend.inbound,
          }),
        });
        const payload = (await response.json().catch(() => ({}))) as Partial<EmailStatusView>;
        if (cancelled) return;
        setEmailStatus({
          inbound: payload.inbound ?? "",
          from: payload.from ?? "",
          canSend: Boolean(payload.canSend),
          keySource: payload.keySource ?? "none",
          error: payload.error,
          checked: true,
        });
      } catch {
        if (!cancelled) setEmailStatus((prev) => ({ ...prev, checked: true }));
      }
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [ready, settings.agentmail.key, settings.agentmail.inbox, settings.resend.key, settings.resend.from, settings.resend.inbound]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => saveConversations(convos), 600);
    return () => window.clearTimeout(timer);
  }, [convos, ready]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const nearBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 260;
    if (nearBottom) node.scrollTop = node.scrollHeight;
  }, [convo?.messages]);

  const patchConvo = useCallback((id: string, updater: (current: Conversation) => Conversation) => {
    const current = convoRef.current;
    if (current && current.id === id) {
      const next = { ...updater(current), updatedAt: Date.now() };
      convoRef.current = next;
      setConvos((prev) => prev.map((item) => (item.id === id ? next : item)));
      return;
    }
    setConvos((prev) => prev.map((item) => (item.id === id ? { ...updater(item), updatedAt: Date.now() } : item)));
  }, []);

  const patchMessage = useCallback(
    (convoId: string, messageId: string, patch: Partial<ThreadMessage>) => {
      patchConvo(convoId, (current) => ({
        ...current,
        messages: current.messages.map((message) =>
          message.id === messageId ? { ...message, ...patch } : message,
        ),
      }));
    },
    [patchConvo],
  );

  const appendMessage = useCallback(
    (convoId: string, message: ThreadMessage) => {
      patchConvo(convoId, (current) => ({ ...current, messages: [...current.messages, message] }));
    },
    [patchConvo],
  );

  const appendText = useCallback(
    (convoId: string, messageId: string, chunk: string) => {
      patchConvo(convoId, (current) => ({
        ...current,
        messages: current.messages.map((message) =>
          message.id === messageId ? { ...message, text: message.text + chunk } : message,
        ),
      }));
    },
    [patchConvo],
  );

  const callModel = useCallback(
    async ({
      participant,
      prompt,
      files,
      onDelta,
    }: {
      participant: Participant;
      prompt: string;
      files: Attachment[];
      onDelta?: (chunk: string) => void;
    }): Promise<{ text: string; ms: number }> => {
      const key = settingsRef.current.keys[participant.provider]?.trim();
      if (!key) {
        throw new Error(
          `No ${PROVIDERS[participant.provider].name} key for ${participant.name}. Add one in Settings.`,
        );
      }
      if (participant.provider === "custom" && !participant.baseUrl?.trim()) {
        throw new Error(
          `${participant.name} points at a custom endpoint with no base URL. Add one in the model picker.`,
        );
      }

      const controller = new AbortController();
      abortRef.current = controller;
      const started = Date.now();

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          provider: participant.provider,
          model: participant.model,
          apiKey: key,
          baseUrl: participant.baseUrl,
          system: "",
          messages: [{ role: "user", text: prompt, attachments: files }],
        }),
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || `Request failed (${response.status}).`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";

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
            const payloadText = trimmed.slice(5).trim();
            if (!payloadText || payloadText === "[DONE]") continue;
            let payload: { type?: string; text?: string; message?: string } | null = null;
            try {
              payload = JSON.parse(payloadText) as { type?: string; text?: string; message?: string };
            } catch {
              payload = null;
            }
            if (!payload) continue;
            if (payload.type === "delta" && payload.text) {
              text += payload.text;
              onDelta?.(payload.text);
            } else if (payload.type === "error") {
              throw new Error(payload.message || "The provider returned an error.");
            }
          }
          index = buffer.indexOf("\n\n");
        }
      }

      return { text, ms: Date.now() - started };
    },
    [],
  );

  const runParticipant = useCallback(
    async ({
      convoId,
      participant,
      phase,
      round,
      files,
      addressed,
      intoId,
    }: {
      convoId: string;
      participant: Participant;
      phase: "opening" | "discussion";
      round: number;
      files: Attachment[];
      addressed: boolean;
      intoId?: string;
    }) => {
      const messageId = intoId ?? uid();
      const skipped = files
        .filter((file) => file.kind !== "text" && !accepts(participant.provider, file.kind))
        .map((file) => `${file.name} (${file.kind})`);

      if (participant.kind === "email") {
        const address = (participant.address || "").trim();
        const emailPatch = {
          status: "waiting" as const,
          emailTo: address,
          emailSentAt: Date.now(),
          text: "",
          error: undefined,
        };
        if (intoId) patchMessage(convoId, intoId, emailPatch);
        else
          appendMessage(convoId, {
            id: messageId,
            kind: "participant",
            authorId: participant.id,
            name: participant.name,
            role: participant.role,
            color: participant.color,
            text: "",
            status: "waiting",
            createdAt: Date.now(),
            round,
            phase,
            attachments: [],
            mentions: [],
            skipped: [],
            emailTo: address,
            emailSentAt: Date.now(),
          });

        if (!address) {
          patchMessage(convoId, messageId, {
            status: "error",
            error: `${participant.name} has no email address yet. Add one in the room panel.`,
          });
          return;
        }
        const status = emailStatusRef.current;
        if (!status.canSend) {
          const reason = status.error || "Email is not set up for this deployment yet.";
          patchMessage(convoId, messageId, {
            status: "error",
            error: status.inbound
              ? `${reason} Replies still arrive at ${status.inbound}.`
              : `${reason} Add an AgentMail key and inbox in Settings.`,
          });
          return;
        }

        const snapshot = convoRef.current;
        if (!snapshot) return;
        const token = threadToken(snapshot.id);
        const thread = renderThread(
          snapshot.messages.filter((message) => message.id !== messageId),
          snapshot.participants,
        );

        try {
          const response = await fetch("/api/email/send", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              agentKey: settingsRef.current.agentmail.key,
              inbox: settingsRef.current.agentmail.inbox,
              key: settingsRef.current.resend.key,
              from: settingsRef.current.resend.from,
              to: address,
              replyTo: settingsRef.current.resend.inbound,
              subject: emailSubject(token, snapshot.title),
              text: emailBriefing({
                name: participant.name,
                role: participant.role,
                thread,
                globalSystem: settingsRef.current.systemPrompt,
                token,
              }),
            }),
          });
          const payload = (await response.json().catch(() => ({}))) as { error?: string };
          if (!response.ok) throw new Error(payload.error || `Could not send the email (${response.status}).`);
          patchMessage(convoId, messageId, { status: "waiting", emailTo: address, emailSentAt: Date.now() });
        } catch (error) {
          patchMessage(convoId, messageId, {
            status: "error",
            error: error instanceof Error ? error.message : "Could not send the email.",
          });
        }
        return;
      }

      if (intoId) {
        patchMessage(convoId, intoId, { text: "", status: "streaming", error: undefined, ms: undefined, skipped });
      } else {
        appendMessage(convoId, {
          id: messageId,
          kind: "participant",
          authorId: participant.id,
          name: participant.name,
          role: participant.role,
          color: participant.color,
          text: "",
          status: "streaming",
          createdAt: Date.now(),
          round,
          phase,
          attachments: [],
          mentions: [],
          skipped,
        });
      }

      const current = convoRef.current;
      if (!current) return;
      const thread = renderThread(
        current.messages.filter((message) => message.id !== messageId),
        current.participants,
      );
      const prompt =
        phase === "opening"
          ? openingPrompt({
              self: participant,
              participants: current.participants,
              thread,
              globalSystem: settingsRef.current.systemPrompt,
              addressed,
            })
          : discussionPrompt({
              self: participant,
              participants: current.participants,
              thread,
              globalSystem: settingsRef.current.systemPrompt,
              round,
              totalRounds: current.rounds,
            });

      try {
        const { ms } = await callModel({
          participant,
          prompt,
          files,
          onDelta: (chunk) => appendText(convoId, messageId, chunk),
        });
        patchMessage(convoId, messageId, { status: "done", ms });
      } catch (error) {
        const aborted = (error as Error)?.name === "AbortError";
        patchMessage(convoId, messageId, {
          status: aborted ? "stopped" : "error",
          error: aborted ? undefined : error instanceof Error ? error.message : "Something went wrong.",
        });
      }
    },
    [appendMessage, appendText, callModel, patchMessage],
  );

  const runTurn = useCallback(
    async (convoId: string) => {
      stopRef.current = false;
      setBusy(true);
      const current = convoRef.current;
      if (!current) {
        setBusy(false);
        return;
      }
      const lastUser = [...current.messages].reverse().find((message) => message.kind === "user");
      const mentioned = lastUser?.mentions ?? [];
      const files = lastUser?.attachments ?? [];
      const ordered = [...current.participants].sort(
        (a, b) => Number(mentioned.includes(b.id)) - Number(mentioned.includes(a.id)),
      );
      const totalRounds = current.rounds;

      try {
        setStage({ label: "Opening answers", round: 0, total: totalRounds });
        if (mentioned.length) {
          for (const participant of ordered) {
            if (stopRef.current) break;
            await runParticipant({
              convoId,
              participant,
              phase: "opening",
              round: 0,
              files,
              addressed: mentioned.includes(participant.id),
            });
          }
        } else {
          await Promise.all(
            ordered.map((participant) =>
              runParticipant({ convoId, participant, phase: "opening", round: 0, files, addressed: false }),
            ),
          );
        }

        for (let round = 1; round <= totalRounds; round += 1) {
          if (stopRef.current) break;
          setStage({ label: `Discussion round ${round}`, round, total: totalRounds });
          for (const participant of current.participants) {
            if (stopRef.current) break;
            // email agents answer once per message; a reply takes minutes, so they sit out the rounds
            if (participant.kind === "email") continue;
            await runParticipant({
              convoId,
              participant,
              phase: "discussion",
              round,
              files: [],
              addressed: false,
            });
          }
        }
      } finally {
        setStage(null);
        setBusy(false);
        abortRef.current = null;
      }
    },
    [runParticipant],
  );

  const processedRepliesRef = useRef<Set<string>>(new Set());
  const hasWaitingEmail = useMemo(
    () => (convo?.messages ?? []).some((message) => message.status === "waiting" && message.emailTo),
    [convo?.messages],
  );

  useEffect(() => {
    if (!ready || !hasWaitingEmail || !emailStatus.inbound) return;
    let cancelled = false;

    const poll = async () => {
      const current = convoRef.current;
      if (!current) return;
      const waiting = current.messages.filter((message) => message.status === "waiting" && message.emailTo);
      if (!waiting.length) return;
      try {
        const response = await fetch("/api/email/inbox", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            agentKey: settingsRef.current.agentmail.key,
            inbox: settingsRef.current.agentmail.inbox,
            key: settingsRef.current.resend.key,
            address: settingsRef.current.resend.inbound,
            token: threadToken(current.id),
          }),
        });
        const payload = (await response.json().catch(() => ({}))) as {
          replies?: { id: string; from: string; text: string; createdAt: string }[];
        };
        if (cancelled) return;
        for (const reply of payload.replies ?? []) {
          if (processedRepliesRef.current.has(reply.id)) continue;
          const from = bareAddress(reply.from);
          const target = waiting.find((message) => bareAddress(message.emailTo || "") === from);
          if (!target) continue;
          processedRepliesRef.current.add(reply.id);
          const text = stripQuoted(reply.text);
          patchMessage(current.id, target.id, {
            status: text ? "done" : "error",
            text,
            error: text ? undefined : "The reply arrived with no text in it.",
            emailTo: undefined,
          });
        }
      } catch {
        /* stay waiting and try again on the next tick */
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 20000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [hasWaitingEmail, ready, settings, patchMessage]);

  const addFiles = useCallback(async (files: File[]) => {
    const next: Attachment[] = [];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        setNote(`${file.name} is over 24 MB, so it was skipped.`);
        continue;
      }
      const kind = kindFromFile(file);
      const base: Attachment = {
        id: uid(),
        name: file.name,
        mime: file.type || "application/octet-stream",
        size: file.size,
        kind,
      };
      try {
        if (kind === "text") base.text = (await file.text()).slice(0, 60000);
        else base.dataUrl = await fileToDataUrl(file);
      } catch {
        setNote(`Could not read ${file.name}.`);
        continue;
      }
      next.push(base);
    }
    if (next.length) setAttachments((prev) => [...prev, ...next]);
  }, []);

  const voice = useVoice({
    settings,
    onRecording: (file, transcript) => {
      void addFiles([file]);
      if (transcript) setDraft((prev) => (prev ? `${prev} ${transcript}` : transcript));
    },
    onTranscript: (text) => setDraft((prev) => (prev ? `${prev} ${text}` : text)),
  });



  const stop = useCallback(() => {
    stopRef.current = true;
    abortRef.current?.abort();
    setStage(null);
  }, []);

  const regenerate = useCallback(
    async (message: ThreadMessage) => {
      const current = convoRef.current;
      if (!current || busyRef.current || !message.authorId) return;
      const participant = current.participants.find((item) => item.id === message.authorId);
      if (!participant) return;
      const lastUser = [...current.messages].reverse().find((item) => item.kind === "user");
      const files = message.phase === "opening" ? lastUser?.attachments ?? [] : [];
      setBusy(true);
      stopRef.current = false;
      try {
        await runParticipant({
          convoId: current.id,
          participant,
          phase: message.phase === "discussion" ? "discussion" : "opening",
          round: message.round,
          files,
          addressed: lastUser?.mentions?.includes(participant.id) ?? false,
          intoId: message.id,
        });
      } finally {
        setBusy(false);
      }
    },
    [runParticipant],
  );

  const proposePlan = useCallback(async () => {
    const current = convoRef.current;
    if (!current || busyRef.current) return;
    const hasAnswers = current.messages.some(
      (message) => message.kind === "participant" && message.status === "done" && message.text.trim(),
    );
    if (!hasAnswers) {
      setNote("Let them answer first, then ask for a plan.");
      return;
    }

    const coordinator =
      current.participants.find((participant) => /plan|lead|coord/i.test(participant.role)) ??
      current.participants[0];
    const messageId = uid();
    const round = Math.max(0, ...current.messages.map((message) => message.round));
    const revision = Math.max(0, ...current.messages.map((message) => message.plan?.revision ?? 0)) + 1;

    patchConvo(current.id, (item) => ({
      ...item,
      messages: item.messages.map((message) =>
        message.kind === "plan" && message.plan && message.plan.status === "draft"
          ? { ...message, plan: { ...message.plan, status: "superseded" as const } }
          : message,
      ),
    }));

    appendMessage(current.id, {
      id: messageId,
      kind: "plan",
      authorId: coordinator.id,
      name: coordinator.name,
      role: coordinator.role,
      color: coordinator.color,
      text: "",
      status: "streaming",
      createdAt: Date.now(),
      round,
      phase: "plan",
      attachments: [],
      mentions: [],
      skipped: [],
      plan: {
        title: "",
        options: [],
        chosen: { option: "", why: "" },
        tasks: [],
        reviews: [],
        status: "draft",
        revision,
      },
    });

    setBusy(true);
    stopRef.current = false;
    try {
      const thread = renderThread(current.messages, current.participants);
      const prompt = planPrompt({
        self: coordinator,
        participants: current.participants,
        thread,
        globalSystem: settingsRef.current.systemPrompt,
        revision,
      });
      const { text } = await callModel({ participant: coordinator, prompt, files: [] });
      const json = extractJson(text);
      const rawTasks = json && Array.isArray(json.tasks) ? (json.tasks as unknown[]) : null;

      if (!json || !rawTasks || rawTasks.length === 0) {
        patchMessage(current.id, messageId, {
          kind: "participant",
          text: text.trim(),
          plan: undefined,
          status: "done",
        });
        setNote(`${coordinator.name} did not come back with a plan. Try again, or ask the group in the thread.`);
        return;
      }

      const options: PlanOption[] = Array.isArray(json.options)
        ? (json.options as unknown[]).slice(0, 4).map((rawOption) => {
            const record = (rawOption ?? {}) as Record<string, unknown>;
            return { name: String(record.name ?? "Option"), tradeoff: String(record.tradeoff ?? "") };
          })
        : [];

      const chosenRaw = (json.chosen ?? {}) as Record<string, unknown>;
      const chosen = {
        option: String(chosenRaw.option ?? options[0]?.name ?? ""),
        why: String(chosenRaw.why ?? ""),
      };

      const tasks: PlanTask[] = rawTasks.slice(0, 6).map((rawTask) => {
        const record = (rawTask ?? {}) as Record<string, unknown>;
        const ownerName = String(record.owner ?? coordinator.name);
        const owner =
          current.participants.find(
            (participant) => participant.name.toLowerCase() === ownerName.toLowerCase(),
          ) ?? coordinator;
        return {
          title: String(record.title ?? "Task"),
          owner: owner.name,
          detail: String(record.detail ?? ""),
        };
      });

      patchMessage(current.id, messageId, {
        plan: {
          title: String(json.title ?? "Plan"),
          options,
          chosen,
          tasks,
          reviews: [],
          status: "draft",
          revision,
        },
        status: "done",
      });
    } catch (error) {
      patchMessage(current.id, messageId, {
        status: "error",
        error: error instanceof Error ? error.message : "Could not build a plan.",
      });
    } finally {
      setBusy(false);
    }
  }, [appendMessage, callModel, patchConvo, patchMessage]);

  const pushUserTurn = useCallback(
    async (text: string, files: Attachment[], thenPlan: boolean) => {
      if (!text && files.length === 0) return;
      setNote("");

      let current = convoRef.current;
      if (!current) {
        const created = newConversation(settingsRef.current.participants, settingsRef.current.rounds);
        convoRef.current = created;
        setConvos((prev) => [created, ...prev]);
        setActiveId(created.id);
        current = created;
      }

      const mentions = resolveMentions(text, current.participants).map((participant) => participant.id);
      const wasEmpty = current.messages.length === 0;

      appendMessage(current.id, {
        id: uid(),
        kind: "user",
        authorId: null,
        name: "You",
        role: "",
        color: "#ecedf2",
        text,
        status: "done",
        createdAt: Date.now(),
        round: 0,
        phase: "opening",
        attachments: files,
        mentions,
        skipped: [],
      });

      if (wasEmpty) patchConvo(current.id, (item) => ({ ...item, title: titleFrom(text), demo: false }));
      else if (current.demo) patchConvo(current.id, (item) => ({ ...item, demo: false }));

      if (busyRef.current) {
        stopRef.current = true;
        abortRef.current?.abort();
        await runRef.current;
      }
      const run = runTurn(current.id);
      runRef.current = run;
      await run;
      if (thenPlan) await proposePlan();
    },
    [appendMessage, patchConvo, proposePlan, runTurn],
  );

  const send = useCallback(async () => {
    const text = draft.trim();
    const files = attachments;
    if (!text && files.length === 0) return;
    const thenPlan = planAfterSendRef.current;
    planAfterSendRef.current = false;
    setDraft("");
    setAttachments([]);
    await pushUserTurn(text, files, thenPlan);
  }, [attachments, draft, pushUserTurn]);


  const reviewPlan = useCallback(
    async (message: ThreadMessage) => {
      const current = convoRef.current;
      if (!current || busyRef.current) return;
      const plan = current.messages.find((item) => item.id === message.id)?.plan;
      if (!plan || !plan.tasks.length) return;

      setReviewingPlan(message.id);
      setBusy(true);
      stopRef.current = false;
      try {
        const thread = renderThread(current.messages, current.participants);
        const planText = planToText(plan);
        const reviewers = current.participants.filter((participant) => participant.id !== message.authorId);

        for (const reviewer of reviewers) {
          if (stopRef.current) break;
          try {
            const { text } = await callModel({
              participant: reviewer,
              prompt: planReviewPrompt({
                self: reviewer,
                participants: current.participants,
                thread,
                planText,
              }),
              files: [],
            });
            const json = extractJson(text);
            const verdict: PlanReview["verdict"] = json?.verdict === "amend" ? "amend" : "accept";
            const review: PlanReview = {
              participantId: reviewer.id,
              name: reviewer.name,
              verdict,
              note: String(json?.note ?? (verdict === "accept" ? "Accepted." : "Wants a change.")),
            };
            const latest = convoRef.current?.messages.find((item) => item.id === message.id)?.plan;
            if (!latest) break;
            patchMessage(current.id, message.id, {
              plan: { ...latest, reviews: [...latest.reviews, review] },
            });
          } catch {
            /* one reviewer failing should not stop the others */
          }
        }
      } finally {
        setReviewingPlan(null);
        setBusy(false);
      }
    },
    [callModel, patchMessage],
  );

  const approvePlan = useCallback(
    (message: ThreadMessage) => {
      const current = convoRef.current;
      if (!current) return;
      const plan = current.messages.find((item) => item.id === message.id)?.plan;
      if (!plan) return;
      patchMessage(current.id, message.id, {
        plan: { ...plan, status: "approved", decidedAt: Date.now() },
      });
      setNote("Plan approved. Nothing runs on its own, so the room is waiting on your next message.");
    },
    [patchMessage],
  );

  const rejectPlan = useCallback(
    async (message: ThreadMessage) => {
      const current = convoRef.current;
      if (!current || busyRef.current) return;
      const plan = current.messages.find((item) => item.id === message.id)?.plan;
      if (!plan) return;
      patchMessage(current.id, message.id, {
        plan: { ...plan, status: "rejected", decidedAt: Date.now() },
      });
      await pushUserTurn(
        "Rejected. Compare the options again and come back with a different plan.",
        [],
        true,
      );
    },
    [patchMessage, pushUserTurn],
  );

  const loadDemo = useCallback(() => {
    const demo = demoConversation();
    convoRef.current = demo;
    setConvos((prev) => [demo, ...prev]);
    setActiveId(demo.id);
    setNote("");
  }, []);

  const startNew = useCallback(() => {
    const created = newConversation(settingsRef.current.participants, settingsRef.current.rounds);
    convoRef.current = created;
    setConvos((prev) => [created, ...prev]);
    setActiveId(created.id);
    setSidebarOpen(false);
    setNote("");
  }, []);

  const removeConvo = useCallback((id: string) => {
    setConvos((prev) => prev.filter((item) => item.id !== id));
    if (convoRef.current?.id === id) {
      convoRef.current = null;
      setActiveId(null);
    }
  }, []);

  const selectConvo = useCallback((id: string) => {
    const found = convos.find((item) => item.id === id) ?? null;
    convoRef.current = found;
    setActiveId(id);
    setSidebarOpen(false);
  }, [convos]);

  const updateParticipants = useCallback(
    (next: Participant[]) => {
      setSettings((prev) => ({ ...prev, participants: next }));
      const current = convoRef.current;
      if (!current) return;
      patchConvo(current.id, (item) => ({ ...item, participants: next }));
    },
    [patchConvo],
  );

  const updateRounds = useCallback(
    (next: number) => {
      setSettings((prev) => ({ ...prev, rounds: next }));
      const current = convoRef.current;
      if (!current) return;
      patchConvo(current.id, (item) => ({ ...item, rounds: next }));
    },
    [patchConvo],
  );

  const participants = convo?.participants ?? settings.participants;
  const rounds = convo?.rounds ?? settings.rounds;
  const messages = convo?.messages ?? [];
  const lastRound = messages.length ? messages[messages.length - 1].round : 0;

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-ink-950 text-chalk">
      <Sidebar
        convos={convos}
        activeId={activeId}
        open={sidebarOpen}
        onSelect={selectConvo}
        onNew={startNew}
        onDelete={removeConvo}
        onOpenSettings={() => setSettingsOpen(true)}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="app-glow border-b border-line/70">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 px-3 py-2.5 sm:px-6">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open threads"
              className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 flex-col">
              <span className="max-w-[46vw] truncate text-[13px] font-semibold tracking-tight text-chalk sm:max-w-none">
                {convo && convo.messages.length ? convo.title : "Both"}
              </span>
              <span className="truncate text-[10.5px] text-mist-dim">
                {participants.length} in the room · {rounds === 0 ? "no discussion rounds" : `${rounds} discussion round${rounds > 1 ? "s" : ""}`}
              </span>
            </div>

            <div className="flex-1" />

            {stage && (
              <span className="hidden items-center gap-1.5 rounded-full border border-line bg-ink-850/80 px-2.5 py-1 text-[10.5px] text-mist sm:flex">
                <Loader2 className="h-3 w-3 animate-spin" />
                {stage.label}
                {stage.round > 0 ? ` · ${stage.round}/${stage.total}` : ""}
              </span>
            )}

            <button
              type="button"
              onClick={proposePlan}
              disabled={busy || messages.length === 0}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-ink-850/70 px-2.5 py-1.5 text-[12px] text-chalk transition hover:border-line-strong hover:bg-ink-800 disabled:opacity-40"
              title="Ask the planner to split the work"
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Split the work</span>
            </button>

            {canInstall && !installed && (
              <button
                type="button"
                onClick={() => void install()}
                aria-label="Install Both on this device"
                title="Install Both on this device"
                className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk"
              >
                <Download className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setRailOpen(true)}
              aria-label="Participants"
              className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk lg:hidden"
            >
              <Users className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings and API keys"
              className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk"
            >
              <Settings2 className="h-4 w-4" />
            </button>
          </div>
        </header>

        {convo?.demo && (
          <div className="border-b border-amber-500/15 bg-amber-500/[0.06] px-3 py-1.5 text-center text-[11px] text-amber-200/80 sm:px-6">
            Sample thread. These answers are saved examples, not live model output.
          </div>
        )}

        <div className="relative flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-2 sm:px-6">
              <div className="mx-auto w-full max-w-3xl pb-6">
                {messages.length === 0 ? (
                  <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 pb-8 pt-14 text-center sm:pt-20">
                    <div className="flex -space-x-2.5">
                      {participants.map((participant) => (
                        <span
                          key={participant.id}
                          className="flex h-10 w-10 items-center justify-center rounded-full text-[12px] font-semibold text-ink-950 ring-2 ring-ink-950"
                          style={{ background: participant.color }}
                        >
                          {initials(participant.name)}
                        </span>
                      ))}
                    </div>
                    <h1 className="mt-5 text-[21px] font-semibold tracking-tight text-chalk sm:text-[25px]">
                      One message. Every mind answers.
                    </h1>
                    <p className="mt-2 max-w-md text-[13px] leading-relaxed text-mist">
                      {participants.length} assistants share this thread. Everyone answers once, then they read
                      each other and argue it out. Jump in whenever you want, or type <span className="text-chalk">@</span>{" "}
                      to aim at one of them.
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-1.5">
                      {SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => setDraft(suggestion)}
                          className="rounded-full border border-line bg-ink-850/60 px-3 py-1.5 text-[12px] text-mist transition hover:border-line-strong hover:text-chalk"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={loadDemo}
                      className="mt-6 flex items-center gap-1.5 text-[11.5px] text-mist-dim underline decoration-line-strong underline-offset-4 transition hover:text-mist"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Load a sample thread to see how it looks
                    </button>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const previous = messages[index - 1];
                    const showDivider = !previous || previous.round !== message.round;
                    return (
                      <Fragment key={message.id}>
                        {showDivider && <RoundDivider round={message.round} total={rounds} />}
                        <ThreadMessageView
                          message={message}
                          participants={participants}
                          onRegenerate={
                            message.kind === "participant" ? () => void regenerate(message) : undefined
                          }
                          onReviewPlan={(target) => void reviewPlan(target)}
                          onAmendPlan={(target) => {
                            planAfterSendRef.current = true;
                            setDraft(`@${target.name} change the plan: `);
                          }}
                          onApprovePlan={approvePlan}
                          onRejectPlan={(target) => void rejectPlan(target)}
                          reviewingPlan={reviewingPlan === message.id}
                          deciding={busy}
                        />
                      </Fragment>
                    );
                  })
                )}

                {stage && (
                  <div className="flex items-center gap-2 px-1 py-2 text-[11.5px] text-mist-dim">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    {stage.label}
                    {stage.round > 0 ? ` ${stage.round} of ${stage.total}` : ""}
                  </div>
                )}
                {lastRound > 0 && messages.length > 0 && !busy && (
                  <p className="px-1 pt-2 text-[11px] text-mist-dim">
                    Everyone has had their say. Send another message, add an @mention, or ask for a split.
                  </p>
                )}
              </div>
            </div>

            <Composer
              draft={draft}
              setDraft={setDraft}
              attachments={attachments}
              onAddFiles={(files) => void addFiles(files)}
              onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((item) => item.id !== id))}
              onSend={() => void send()}
              onStop={stop}
              busy={busy}
              recordingMs={voice.recordingMs}
              onStartRecording={() => void voice.startRecording()}
              onStopRecording={voice.stopRecording}
              onCancelRecording={voice.cancelRecording}
              transcribing={voice.transcribing}
              dictating={voice.dictating}
              onToggleDictation={voice.toggleDictation}
              note={voice.note || note}
              participants={participants}
              placeholder={
                busy
                  ? "Jump in, or type @ to aim at one of them"
                  : `Message all ${participants.length} of them`
              }
            />
          </div>

          <aside className="hidden w-[296px] shrink-0 border-l border-line/70 bg-ink-900/40 lg:block">
            <div className="h-full overflow-y-auto p-3">
              <ParticipantRail
                participants={participants}
                onChange={updateParticipants}
                rounds={rounds}
                onRoundsChange={updateRounds}
                onAdd={(kind) => updateParticipants([...participants, newParticipant(participants, kind)])}
                onRemove={(id) =>
                  updateParticipants(participants.filter((participant) => participant.id !== id))
                }
                keys={settings.keys}
                emailState={{
                  receive: Boolean(emailStatus.inbound),
                  send: emailStatus.canSend,
                  error: emailStatus.error,
                }}
              />
              <p className="mt-3 rounded-xl border border-line bg-ink-850/50 p-2.5 text-[10.5px] leading-relaxed text-mist-dim">
                The <span className="text-mist">Instinct persona</span> is a prompt that copies this assistant&apos;s
                working style, running on your own provider key. It is not the real Instinct service, which has no
                public API.
              </p>
            </div>
          </aside>
        </div>
      </main>

      {railOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close participants"
            onClick={() => setRailOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-line-strong bg-ink-900 p-4 pb-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[13px] font-medium text-chalk">The room</h2>
              <button
                type="button"
                onClick={() => setRailOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ParticipantRail
              participants={participants}
              onChange={updateParticipants}
              rounds={rounds}
              onRoundsChange={updateRounds}
              onAdd={(kind) => updateParticipants([...participants, newParticipant(participants, kind)])}
              onRemove={(id) =>
                updateParticipants(participants.filter((participant) => participant.id !== id))
              }
              keys={settings.keys}
              emailState={{
                receive: Boolean(emailStatus.inbound),
                send: emailStatus.canSend,
                error: emailStatus.error,
              }}
            />
          </div>
        </div>
      )}

      <SettingsPanel
        open={settingsOpen}
        settings={settings}
        emailStatus={emailStatus}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
        onClearAll={() => {
          setConvos([]);
          setActiveId(null);
          convoRef.current = null;
          setSettings({ ...defaultSettings });
          window.localStorage.removeItem("both:conversations:v2");
          window.localStorage.removeItem("both:settings:v2");
          setSettingsOpen(false);
        }}
      />
    </div>
  );
}
