/**
 * Resend credentials come from the server environment first (Vercel env vars),
 * then from whatever the browser sent, so the app works without asking the user
 * to paste anything when the deployment already holds the key.
 */

export function resolveKey(fromBrowser?: string): string {
  return (fromBrowser || "").trim() || (process.env.RESEND_API_KEY || "").trim();
}

export function resolveInbound(fromBrowser?: string): string {
  return (fromBrowser || "").trim() || (process.env.RESEND_INBOUND_ADDRESS || "").trim();
}

export function resolveFrom(fromBrowser?: string): string {
  return (fromBrowser || "").trim() || (process.env.RESEND_FROM_ADDRESS || "").trim();
}

export function keySource(fromBrowser?: string): "browser" | "server" | "none" {
  if ((fromBrowser || "").trim()) return "browser";
  if ((process.env.RESEND_API_KEY || "").trim()) return "server";
  return "none";
}

/** Resend returns JSON errors; show the sentence, not the payload. */
export function resendError(raw: string, status: number): string {
  try {
    const parsed = JSON.parse(raw) as { message?: string };
    if (parsed?.message) return `Resend: ${parsed.message}`;
  } catch {
    /* not JSON */
  }
  return `Resend: ${raw.slice(0, 200) || `HTTP ${status}`}`;
}

export type VerifiedDomain = { name: string };

/** Domains that are verified and allowed to send. */
export async function listSendableDomains(key: string): Promise<VerifiedDomain[]> {
  const response = await fetch("https://api.resend.com/domains", {
    headers: { authorization: `Bearer ${key}` },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(resendError(raw, response.status));
  let parsed: { data?: { name?: string; status?: string; capabilities?: { sending?: string } }[] } = {};
  try {
    parsed = JSON.parse(raw) as typeof parsed;
  } catch {
    parsed = {};
  }
  return (parsed.data ?? [])
    .filter((domain) => domain.name && domain.status === "verified" && domain.capabilities?.sending === "enabled")
    .map((domain) => ({ name: String(domain.name) }));
}

export type EmailStatus = {
  inbound: string;
  from: string;
  canSend: boolean;
  verifiedDomains: string[];
  keySource: "browser" | "server" | "none";
  error?: string;
};

/** What the app can honestly claim about email right now. */
export async function resolveStatus(input: {
  key?: string;
  from?: string;
  address?: string;
}): Promise<EmailStatus> {
  const key = resolveKey(input.key);
  const inbound = resolveInbound(input.address);
  let from = resolveFrom(input.from);
  const status: EmailStatus = {
    inbound,
    from,
    canSend: false,
    verifiedDomains: [],
    keySource: keySource(input.key),
  };

  if (!key) {
    status.error = "No Resend API key on the server or in Settings.";
    return status;
  }

  try {
    const domains = await listSendableDomains(key);
    status.verifiedDomains = domains.map((domain) => domain.name);

    if (from) {
      status.canSend = domains.some((domain) => from.toLowerCase().endsWith(`@${domain.name.toLowerCase()}`));
      if (!status.canSend) {
        status.error = domains.length
          ? `Send from (${from}) is not on a domain verified in Resend.`
          : "Resend will not send to another address until a domain is verified in Resend.";
      }
    } else if (domains.length) {
      from = `both@${domains[0].name}`;
      status.from = from;
      status.canSend = true;
    } else {
      status.error = "Resend will not send to another address until a domain is verified in Resend.";
    }
  } catch (error) {
    status.error = error instanceof Error ? error.message : "Could not check Resend domains.";
  }

  return status;
}
