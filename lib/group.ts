import { INSTINCT_PERSONA_PROMPT } from "./persona";
import type { Participant, ThreadMessage } from "./types";

export const PARTICIPANT_COLORS = ["#5b8def", "#d97757", "#10a37f", "#a78bfa"];

export const ROLE_PRESETS = ["Planner", "Builder", "Reviewer", "Researcher", "Critic", "Editor"];

export const NAME_PRESETS = ["Nova", "Ada", "Kai", "Vera", "Milo", "Juno"];

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function resolveMentions(text: string, participants: Participant[]): Participant[] {
  const found: Participant[] = [];
  for (const participant of participants) {
    if (!participant.name.trim()) continue;
    const pattern = new RegExp(`@${escapeRegExp(participant.name.trim())}(?![\\w-])`, "i");
    if (pattern.test(text)) found.push(participant);
  }
  return found;
}

const GROUP_RULES = `You are one of a few AI assistants in a group chat with the user. Every participant reads the whole thread and can see what the others said.
Rules you always follow:
- Speak only as yourself. Never write another participant's turn and never answer on their behalf.
- Be short. 120 words at most unless the user asked for depth.
- No preamble, no "great question", no restating the question back.
- Engage with what the others actually said: agree with a named point, disagree with it, or add the thing they missed. Do not repeat it.
- Plain markdown. No headings unless the answer genuinely needs them.
- When the user gives you a project or a task, compare concrete options with their trade-offs (approach, and the UX/UI direction where it matters) instead of giving one generic answer. Name the participant you are answering.`;

/** Extra system text for a participant that carries the Instinct persona. */
export function personaBlock(self: Participant): string {
  return self.persona === "instinct" ? INSTINCT_PERSONA_PROMPT : "";
}

function roster(participants: Participant[], self: Participant): string {
  const others = participants.filter((p) => p.id !== self.id);
  if (!others.length) return "You are the only participant.";
  return `The other participants are: ${others
    .map((p) => `${p.name} (${p.role.toLowerCase()})`)
    .join(", ")}.`;
}

/** The whole thread as one readable block, which each call gets as a single user message. */
export function renderThread(messages: ThreadMessage[], participants: Participant[]): string {
  const lines: string[] = [];
  for (const message of messages) {
    if (message.kind === "user") {
      const attached = message.attachments.map((a) => `[attached ${a.name} (${a.kind})]`).join(" ");
      const to = message.mentions.length
        ? ` (addressed ${message.mentions
            .map((id) => participants.find((p) => p.id === id)?.name)
            .filter(Boolean)
            .join(", ")})`
        : "";
      lines.push(`User${to}: ${message.text}${attached ? ` ${attached}` : ""}`.trim());
      continue;
    }
    if (message.kind === "plan" && message.plan) {
      const plan = message.plan;
      const options = plan.options.map((option) => `- ${option.name}: ${option.tradeoff}`).join("\n");
      const tasks = plan.tasks
        .map((task, index) => `${index + 1}. ${task.title} -> ${task.owner}: ${task.detail}`)
        .join("\n");
      lines.push(
        `${message.name} (${message.role.toLowerCase()}) proposed a plan (${plan.status}):\nOptions compared:\n${options}\nChosen: ${plan.chosen.option} because ${plan.chosen.why}\nOrder of work:\n${tasks}`,
      );
      continue;
    }
    if (!message.text.trim()) continue;
    lines.push(`${message.name} (${message.role.toLowerCase()}): ${message.text.trim()}`);
  }
  return lines.join("\n\n");
}

export function openingPrompt({
  self,
  participants,
  thread,
  globalSystem,
  addressed,
}: {
  self: Participant;
  participants: Participant[];
  thread: string;
  globalSystem: string;
  addressed: boolean;
}): string {
  return [
    GROUP_RULES,
    `You are ${self.name}, the ${self.role.toLowerCase()} of this group. ${roster(participants, self)}`,
    personaBlock(self),
    globalSystem.trim() ? `Standing instruction from the user: ${globalSystem.trim()}` : "",
    `The thread so far:\n\n${thread || "(nothing yet)"}`,
    addressed
      ? `The user addressed you directly by name. Answer their latest message as ${self.name}, from your role as ${self.role.toLowerCase()}.`
      : `Answer the user's latest message as ${self.name}, from your role as ${self.role.toLowerCase()}. Give your own angle, not a summary of the others.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function discussionPrompt({
  self,
  participants,
  thread,
  globalSystem,
  round,
  totalRounds,
}: {
  self: Participant;
  participants: Participant[];
  thread: string;
  globalSystem: string;
  round: number;
  totalRounds: number;
}): string {
  return [
    GROUP_RULES,
    `You are ${self.name}, the ${self.role.toLowerCase()} of this group. ${roster(participants, self)}`,
    personaBlock(self),
    globalSystem.trim() ? `Standing instruction from the user: ${globalSystem.trim()}` : "",
    `The thread so far:\n\n${thread}`,
    `This is discussion round ${round} of ${totalRounds}. Everyone has answered once, and now you talk to each other.
Write 80 words at most. Do exactly one of these, and name the person you are answering:
- disagree with a specific point and say why,
- add the thing they missed,
- say what you would do differently.
If you truly have nothing to add, agree in one sentence and name what you agree with. Do not summarise the thread.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function planPrompt({
  self,
  participants,
  thread,
  globalSystem,
  revision,
}: {
  self: Participant;
  participants: Participant[];
  thread: string;
  globalSystem: string;
  revision: number;
}): string {
  const names = participants.map((p) => p.name).join(", ");
  return [
    GROUP_RULES,
    `You are ${self.name}, the ${self.role.toLowerCase()} of this group. ${roster(participants, self)}`,
    globalSystem.trim() ? `Standing instruction from the user: ${globalSystem.trim()}` : "",
    `The thread so far:\n\n${thread}`,
    `The room has discussed enough. Write the ONE final plan the user will approve or reject. It has to reflect what the room actually argued, including the option you did not pick.
Return ONLY a JSON object, no prose and no code fence:
{"title":"<short plan title>","options":[{"name":"<approach or UX direction>","tradeoff":"<the honest cost of it>"}],"chosen":{"option":"<one of the options, verbatim>","why":"<one or two sentences: why this one wins for this project>"},"tasks":[{"title":"<step, in the order it should happen>","owner":"<participant name>","detail":"<one sentence of scope>"}]}
Rules: 2 or 3 options. 3 to 5 tasks, ordered. "owner" must be exactly one of: ${names}. Nothing outside the JSON.
${revision > 1 ? `This replaces a plan the user rejected or asked to change. Fix what they objected to and say what changed in the "why" field.` : ""}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function planReviewPrompt({
  self,
  participants,
  thread,
  planText,
}: {
  self: Participant;
  participants: Participant[];
  thread: string;
  planText: string;
}): string {
  return [
    `You are ${self.name}, the ${self.role.toLowerCase()} of a group of AI assistants working with the user.`,
    personaBlock(self),
    `The thread so far:\n\n${thread}`,
    `A plan was proposed:\n\n${planText}`,
    `Return ONLY this JSON, no prose and no code fence:
{"verdict":"accept"|"amend","note":"<one sentence: what you accept, or the specific change you want>"}
Use "amend" only if you would change who owns a task or the scope of a task.`,
    `The group is: ${participants.map((p) => `${p.name} (${p.role.toLowerCase()})`).join(", ")}.`,
  ].join("\n\n");
}

export function planToText(plan: {
  title: string;
  options: { name: string; tradeoff: string }[];
  chosen: { option: string; why: string };
  tasks: { title: string; owner: string; detail: string }[];
}): string {
  const options = plan.options.map((option) => `- ${option.name}: ${option.tradeoff}`).join("\n");
  const tasks = plan.tasks.map((task, index) => `${index + 1}. ${task.title} -> ${task.owner}: ${task.detail}`).join("\n");
  return `${plan.title}\nOptions compared:\n${options}\nChosen: ${plan.chosen.option} because ${plan.chosen.why}\nOrder of work:\n${tasks}`;
}

export function extractJson(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function participantLabel(participant: Participant): string {
  return `${participant.name} · ${participant.role}`;
}
