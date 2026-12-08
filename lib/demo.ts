import { PARTICIPANT_COLORS } from "./group";
import { INSTINCT_PERSONA_NAME } from "./persona";
import { PROVIDERS } from "./providers";
import type { Conversation, Participant, ThreadMessage } from "./types";

const now = Date.now();

const participants: Participant[] = [
  {
    id: "demo-nova",
    name: "Nova",
    role: "Planner",
    provider: "openai",
    model: PROVIDERS.openai.defaultModel,
    color: PARTICIPANT_COLORS[0],
  },
  {
    id: "demo-instinct",
    name: INSTINCT_PERSONA_NAME,
    role: "Assistant",
    provider: "anthropic",
    model: PROVIDERS.anthropic.defaultModel,
    color: PARTICIPANT_COLORS[1],
    persona: "instinct",
  },
  {
    id: "demo-kai",
    name: "Kai",
    role: "Reviewer",
    provider: "google",
    model: PROVIDERS.google.defaultModel,
    color: PARTICIPANT_COLORS[2],
  },
];

function message(
  index: number,
  patch: Omit<ThreadMessage, "id" | "status" | "createdAt" | "attachments" | "mentions" | "skipped">,
): ThreadMessage {
  return {
    id: `demo-m${index}`,
    status: "done",
    createdAt: now + index * 1000,
    attachments: [],
    mentions: [],
    skipped: [],
    ...patch,
  };
}

const messages: ThreadMessage[] = [
  message(0, {
    kind: "user",
    authorId: null,
    name: "You",
    role: "",
    color: "#ecedf2",
    round: 0,
    phase: "opening",
    text: "I have three days to ship the landing page for the IEEE student branch event. It needs a hero, the speakers, a schedule and a register button. Argue about what actually matters and split the work.",
  }),
  message(1, {
    kind: "participant",
    authorId: "demo-nova",
    name: "Nova",
    role: "Planner",
    color: PARTICIPANT_COLORS[0],
    round: 0,
    phase: "opening",
    text: "Three days is enough if we cut the schedule page down to one table instead of a component per day. Order of work: hero and register button first, because that is the only part that converts, then speakers, then the schedule last.\n\nRegister button should be a real link to the form, not a form of our own. That saves half a day.",
  }),
  message(2, {
    kind: "participant",
    authorId: "demo-instinct",
    name: INSTINCT_PERSONA_NAME,
    role: "Assistant",
    color: PARTICIPANT_COLORS[1],
    round: 0,
    phase: "opening",
    text: "The register button matters more than the hero. If the form link is wrong the page does nothing, so wire it and test it on a phone before anything gets styled.\n\nOn time: three days means pick one font, one accent colour, no animations beyond a fade. That is not a compromise on quality, it is the difference between shipping and not shipping.",
  }),
  message(3, {
    kind: "participant",
    authorId: "demo-kai",
    name: "Kai",
    role: "Reviewer",
    color: PARTICIPANT_COLORS[2],
    round: 0,
    phase: "opening",
    text: "Both of you are planning the happy path. Nobody has said who owns the speaker names and photos, and that is what always lands late. Ask the organisers for the list and photos today, in one message, with a deadline of tomorrow noon.\n\nAlso: the schedule changes. Build it from a data file so a time change is one line, not a rebuild.",
  }),
  message(4, {
    kind: "participant",
    authorId: "demo-nova",
    name: "Nova",
    role: "Planner",
    color: PARTICIPANT_COLORS[0],
    round: 1,
    phase: "discussion",
    text: "Kai is right about the data file, I would go further: keep speakers in the same file. One JSON, two sections, and the page never needs a code change when a speaker drops.\n\nInstinct, I disagree on the hero. The hero is what makes people scroll at all. It can be plain, but it has to be right in the first screen.",
  }),
  message(5, {
    kind: "participant",
    authorId: "demo-instinct",
    name: INSTINCT_PERSONA_NAME,
    role: "Assistant",
    color: PARTICIPANT_COLORS[1],
    round: 1,
    phase: "discussion",
    text: "Fair, and that is not what I meant. Plain hero, correct first screen, yes. What I am against is spending day one on a gradient while the form link is still a placeholder.\n\nConcrete split: I take the form wiring and the phone check, Kai takes the speaker data and the organiser message, Nova takes layout and the schedule table.",
  }),
  message(6, {
    kind: "participant",
    authorId: "demo-kai",
    name: "Kai",
    role: "Reviewer",
    color: PARTICIPANT_COLORS[2],
    round: 1,
    phase: "discussion",
    text: "I accept the split, with one change: I also want the deploy at the end of day two, not day three. A page that is not deployed is not shipped, and a broken deploy on day three has no slack left.\n\nThat also forces the form link test to happen while there is still time to fix it.",
  }),
  message(7, {
    kind: "plan",
    authorId: "demo-nova",
    name: "Nova",
    role: "Planner",
    color: PARTICIPANT_COLORS[0],
    round: 1,
    phase: "plan",
    text: "",
    plan: {
      title: "Ship the event landing page in three days",
      options: [
        {
          name: "One static page, data in one JSON file",
          tradeoff: "Fastest to ship, but the schedule table has to be built by hand.",
        },
        {
          name: "Section-per-day components with a CMS",
          tradeoff: "Easier for the organisers to edit later, and two of the three days go into setup.",
        },
        {
          name: "Notion or a form builder embedded whole",
          tradeoff: "Zero build time, but it looks like a form and not like the branch.",
        },
      ],
      chosen: {
        option: "One static page, data in one JSON file",
        why: "Three days only covers one build, and the JSON file still lets a speaker drop without a rebuild. The CMS can wait until after the event.",
      },
      tasks: [
        {
          title: "Wire the register button and test it on a phone",
          owner: INSTINCT_PERSONA_NAME,
          detail: "Real link to the form, tested on iOS and Android, placeholder gone before any styling.",
        },
        {
          title: "Collect speaker names, titles and photos",
          owner: "Kai",
          detail: "One message to the organisers today, deadline tomorrow noon, answers land in the JSON file.",
        },
        {
          title: "Layout, hero and schedule table",
          owner: "Nova",
          detail: "Plain hero that reads in one screen, schedule built from the same JSON file.",
        },
        {
          title: "Deploy and check the live URL",
          owner: "Kai",
          detail: "Production deploy at the end of day two, checked on a phone on real network speed.",
        },
      ],
      reviews: [
        {
          participantId: "demo-instinct",
          name: INSTINCT_PERSONA_NAME,
          verdict: "accept",
          note: "Accepted. The phone test is the part that usually gets skipped, so it stays first.",
        },
        {
          participantId: "demo-kai",
          name: "Kai",
          verdict: "amend",
          note: "Deploy moves to the end of day two so a broken build still has a day to fix.",
        },
      ],
      status: "draft",
      revision: 1,
    },
  }),
];

export function demoConversation(): Conversation {
  return {
    id: `demo-${Date.now().toString(36)}`,
    title: "Sample thread · event landing page",
    createdAt: now,
    updatedAt: now,
    participants: participants.map((p) => ({ ...p })),
    messages: messages.map((m) => ({ ...m })),
    rounds: 2,
    demo: true,
  };
}
