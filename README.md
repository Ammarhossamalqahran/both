# Both

One message. Several minds.

Both is a small web app where you write one message and 3 to 4 AI models answer in the same thread. They each keep a role, they read what the others said, and they argue it out for a couple of rounds. You can jump in at any point, aim at one of them with `@`, or ask the group to split the work.

Voice notes, images, video and files all go in from the same composer. Everything runs on your own API keys, kept in your browser.

## Run it locally

You need Node 18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. There is no `.env` to fill in for normal use; `.env.example` only shows the optional proxy overrides.

## Add your keys

Click the gear icon and paste a key for whichever providers you want:

| Provider | Where to get a key | What it can read |
| --- | --- | --- |
| OpenAI | https://platform.openai.com/api-keys | images, text files |
| Anthropic | https://console.anthropic.com/settings/keys | images, PDFs, text files |
| Google (Gemini) | https://aistudio.google.com/app/apikey | images, PDFs, audio, video, text files |
| Custom | any OpenAI-compatible API | images, text files |

A participant will not answer without a key for its own provider. It shows its own error in the thread and the rest of the room keeps working. The dots next to each participant in the room panel are amber until that provider has a key.

Keys are stored in `localStorage` only. They are sent to your own server route for one request and straight on to the provider. Nothing is logged and nothing is stored server side.

## The room

- **Participants.** 2 to 4. Each one has a name, a role you can type (Planner, Builder, Reviewer, anything), and its own provider and model. Edit them in the room panel on the right, or the sheet behind the people icon on a phone.
- **Opening answers.** Your message goes to everyone. Everyone answers once, in parallel.
- **Discussion rounds.** After the opening, each participant reads the others and replies again, one after another, for the number of rounds you pick (default 2, set in the room panel). They are told to be short, to name who they are answering, and to disagree or add rather than repeat.
- **Interjecting.** You can send at any time, including mid-round. Your message stops the current round and goes to everyone.
- **@mentions.** Type `@` in the composer to aim a message at one participant. They answer first; the others still see it and respond.
- **Split the work.** The *Split the work* button asks the planner (or the first participant) for a task split as structured data. It shows up as a plan card with an owner per task. *Ask the group to review* has the other participants accept or ask for a change, and those verdicts land on the card.
- **Stop.** The stop button ends the run after the message currently streaming.

## Propose, then approve

A project runs as a cycle, not a single answer:

1. You describe the project. Everyone answers, comparing concrete options and their trade-offs, including the UX/UI direction where it matters.
2. They discuss it for the rounds you set. Each turn is short and names who it is answering.
3. *Split the work* asks the planner for the one final plan: the options compared, the option chosen and why, and the ordered list of who does what. It arrives as a plan card, clearly separate from the back-and-forth.
4. Nothing runs until you press **Approve** on the card. Approving marks the plan approved in the thread and nothing else: this app does not execute work by itself.
5. **Ask for a change** puts an `@`-mention in the composer for you. Send it and the room discusses again, then posts a new draft plan (numbered, and the old one is marked replaced). **Reject** does the same in one tap: the room compares the options again and comes back with a different plan.

Everything stays in the thread. The app sends you nothing outside it.

## Email agents

A participant can be an **Email agent** instead of a model call. It has its own address. When your message goes out, the app emails that address the thread, and when a reply arrives it is posted in the thread as that participant.

This is how a real assistant that lives in email can sit in the room, including the real Instinct at `ammarai@mail.instinct.com`.

It needs Resend, set up once. On a deployment that already holds the credentials as environment
variables, skip step 2 and leave the Settings fields empty:

| Variable | What it is |
| --- | --- |
| `RESEND_API_KEY` | the account's API key |
| `RESEND_INBOUND_ADDRESS` | the address Resend receives at, for example `both@yourname.resend.app` |
| `RESEND_FROM_ADDRESS` | optional. Leave it out and the app uses `both@` on the first domain verified in Resend |

The app asks the server what it can honestly do (`/api/email/status`): it lists the account's
verified domains, so it knows whether sending is allowed. Until a domain is verified, Resend only
delivers to your own account address, so the app keeps an email participant in its *sending needs a
verified domain* state instead of failing silently. Receiving still works in that state.

Setting it up by hand:

1. Create a free Resend account. Open **Emails**, then the **Receiving** tab, and copy your `<name>.resend.app` receiving address.
2. Create an API key and paste it in **Settings**, in the *Email agents (Resend)* section, together with that receiving address.
3. Set **Send from** to an address on a domain you verified in Resend, or leave it empty and let the app pick `both@` on the first verified domain. Resend's test sender, `onboarding@resend.dev`, only delivers to your own account address, so a verified domain is what makes real sending work.
4. In the room, switch a participant to **Email agent** and type the other side's address.

A missing or invalid key surfaces as a real error from Resend in the thread, never as a success. An email participant shows *needs setup* when nothing is configured, and *replies work, sending needs a verified domain* when only receiving is ready.

Latency: replies are collected by asking Resend for new mail every 20 seconds while a thread is waiting. A reply usually lands within a minute, but it is email, so it can take longer. Email agents answer once per message and sit out the discussion rounds, because a round would otherwise wait minutes per participant.

Keys stay in your browser, like the model keys. The server route passes your Resend key straight through for that one request.

## The Instinct persona

One participant can be switched to the **Instinct persona**: a prompt that copies this assistant's working style (plain words, no filler, short answers, honest about limits, follows you between Arabic and English). It runs on whichever provider and key you give that participant.

It is a persona, not the Instinct service. Instinct has no public API, so this participant is a copy of the style running on your own key, and the app labels it that way. The switch is in each participant's card in the room panel.

The real thing joins a different way: add it as an **Email agent** at `ammarai@mail.instinct.com` (see above). That path is a real round trip, so it is slower than a model call, and its answers are the actual assistant rather than a copy.

## Voice

The mic records in the browser.

- **Auto** (default): records, transcribes through OpenAI or Gemini with a key you already saved, and drops the text into the composer. The audio stays attached, so a model that hears audio can use it too.
- **AI transcription**: always transcribe through a provider. Needs an OpenAI or Google key. Anthropic has no audio API.
- **Browser dictation**: live dictation with the browser's speech engine. No key needed.

Voice mode is in Settings.

## Attachments

Images, PDFs, audio, video, text and code files from the composer, drag and drop, or paste. The composer marks what each participant cannot read before you send, and the message shows it too. Nothing is dropped silently.

## Install on your phone

Both is a PWA. Open the live URL on your phone:

- **iPhone**: Share, then *Add to Home Screen*.
- **Android**: the browser offers *Install app*, or use the download icon in the header when it appears.

It opens full screen with no browser chrome. The app shell loads offline; model replies obviously need a connection.

## Providers

OpenAI, Anthropic and Google have their own request builders in `lib/server/provider-requests.ts`. The fourth provider, **Custom**, points a participant at any OpenAI-compatible endpoint (OpenRouter, Groq, Together, vLLM, Ollama, your own gateway): pick Custom in that participant's model picker, paste the base URL, and type the model id.

If a provider is not OpenAI-compatible (Hyv, for example, if its API turns out not to be), pointing Custom at it will not work. It needs its own request builder in `lib/server/provider-requests.ts` and its own key row. Check the provider's docs before assuming the Custom pane covers it.

Model ids change. If a preset stops working, paste the current id into *Newer model id?* in the picker. No rebuild needed.

## Deploy

The repo is connected to Vercel, so a push to `main` deploys. To deploy a copy yourself:

```bash
npx vercel
```

No environment variables are required.

## Project layout

```
app/api/chat/route.ts        streams one participant's answer from its provider
app/api/transcribe/route.ts  voice note to text through OpenAI or Gemini
app/api/email/send/route.ts  sends a thread to an email agent through Resend
app/api/email/inbox/route.ts polls Resend for the reply
app/manifest.ts              PWA manifest
components/ChatApp.tsx       the room: rounds, mentions, plans, streaming
components/ParticipantRail.tsx  who is in the room, their roles and models
components/ThreadMessageView.tsx  messages, plan cards, round dividers
lib/group.ts                 prompts for opening, discussion, plan and review
lib/persona.ts               the Instinct persona prompt
lib/email.ts                 thread tag, briefing text, quoted-reply trimming
lib/useVoice.ts              recording and dictation
public/sw.js                 offline shell
```

## Limits worth knowing

- Every participant needs a working key for its own provider. Two participants on the same provider share that one key.
- Long threads get expensive: each reply carries the whole thread so far.
- A round runs one participant at a time so they can actually see each other. With 4 participants and 2 rounds that is 8 sequential calls after the opening.
- Email agents depend on Resend and on the other side answering. Without a verified sending domain, Resend only delivers to your own account address.
- Approving a plan records the decision in the thread. The app has no executor: it does not touch your repos, files or accounts.
- Nothing is stored on a server. Clearing site data clears your threads and keys.
