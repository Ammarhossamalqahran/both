# Both

One message. Two minds.

Both is a small web app where you type a question once and two AI models answer side by side, each in its own column, with a combined thread view when you want the conversation in order. Voice notes, images, video and files all go in from the same composer.

It runs on your own API keys. Keys live in your browser's `localStorage` and are sent straight to the provider you picked through this app's own server route. Nothing is stored on the server and nothing is logged.

## Run it locally

You need Node 18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

There is no `.env` to fill in. `.env.example` is there only to show that no server-side keys are used.

## Add your keys

Click the gear icon (or **Settings & API keys** in the sidebar) and paste a key for whichever providers you want:

| Provider | Where to get a key | What it can read |
| --- | --- | --- |
| OpenAI | https://platform.openai.com/api-keys | images, text files |
| Anthropic | https://console.anthropic.com/settings/keys | images, PDFs, text files |
| Google (Gemini) | https://aistudio.google.com/app/apikey | images, PDFs, audio, video, text files |
| Custom | any OpenAI-compatible API you point a pane at | images, text files |

**A pane will not answer without a key for its provider.** Each pane shows its own error if the key is missing or wrong, and the other pane keeps working.

Keys are stored only in this browser. Clearing site data, or the "Clear all chats and keys" button in Settings, removes them.

## Picking models

Each pane has its own provider and model picker. The list is in `lib/providers.ts`. If a provider retires a model id, open the picker and paste the current id into **Newer model id?** — no rebuild needed.

Defaults: GPT-4.1 on the left, Claude Sonnet 4.5 on the right.

### Custom and OpenAI-compatible endpoints

The fourth provider, **Custom**, points a pane at any OpenAI-compatible API (OpenRouter, Groq, Together, vLLM, Ollama, your own gateway). Open the pane's model picker, choose **Custom**, paste the base URL (`https://api.example.com/v1`), then type the model id. Requests go to `<base>/chat/completions` with the **Custom endpoint** key from Settings.

Optional environment overrides exist for proxying, and are not needed for normal use: `OPENAI_BASE_URL`, `ANTHROPIC_BASE_URL`, `GOOGLE_BASE_URL`.

## Voice notes

The mic button records in the browser.

- **Auto** (default): records a voice note, sends the audio to OpenAI or Gemini for transcription using a key you already saved, and drops the text into the composer. The audio file stays attached, so Gemini can also listen to the actual recording.
- **AI transcription**: always transcribe through a provider's audio API. Needs an OpenAI or Google key. Anthropic has no audio API.
- **Browser dictation**: live dictation with the browser's speech engine (Chrome). No key needed, and it works offline, but the text is never sent as audio.

Voice mode is in Settings. Recordings are capped by the browser's own limits; anything over 24 MB per file is skipped.

## Attachments

Attach from the paperclip, drag and drop, or paste an image. Files go to the models that accept them:

- Images: all three providers.
- PDFs: Anthropic and Gemini.
- Audio and video: Gemini.
- Text, code and CSV: sent inline to all three.

When a file cannot reach one pane, the composer says so before you send, and the answer card lists what that model could not read. Nothing is silently dropped.

## Deploy to Vercel

```bash
npx vercel
```

Or import the repo at https://vercel.com/new. There are no environment variables to set: the app is a Next.js App Router project with two server routes (`/api/chat`, `/api/transcribe`) that pass your browser-side key through to the provider for that one request.

## How it fits together

```
app/
  page.tsx                 the app shell
  api/chat/route.ts        streams a provider answer back as server-sent events
  api/transcribe/route.ts  voice note to text (OpenAI or Gemini)
components/                composer, panes, thread view, settings, markdown
lib/providers.ts           provider metadata, model list, what each can read
lib/server/                per-provider request builders (OpenAI, Anthropic, Gemini)
lib/store.ts               localStorage persistence
```

Chats are kept in this browser only. Long conversations with many images can hit the storage quota; the app then keeps the text and drops older attachments from storage.

## Troubleshooting

- **"Add your ... API key"** — that pane has no key. Settings, paste, done.
- **401 from a provider** — the key is wrong, expired, or has no credit.
- **404 or "model not found"** — the model id was retired. Paste the current id in the model picker.
- **Mic does nothing** — allow microphone access for the site. Browser dictation needs Chrome or Edge.
