// The site side of handoff links (SPEC.md), with no dependencies.
// Storage is an in-memory Map here; use your database in practice.
import { createHash, randomInt } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const TOKEN = /^[A-Za-z0-9]{24}$/;
const DAY = 86_400_000;
const MAX_PEOPLE = 20;
const links = new Map(); // sha256(token) -> { kind, value, currency, expiresAt, opens, people, credited }

const hash = (token) => createHash("sha256").update(token).digest("hex");

/** 1. An agent built something: mint a link to hand it. */
export function mintHandoff(artifactUrl, { kind = "other", value = null, currency = null, days = 30 } = {}) {
  const token = Array.from({ length: 24 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  links.set(hash(token), { kind, value, currency, expiresAt: Date.now() + Math.min(days, 90) * DAY, opens: 0, people: [], credited: null });
  const url = new URL(artifactUrl);
  url.searchParams.set("pl_ho", token);
  return url.toString(); // give this to the agent; never store the token itself
}

/** 1b. The receipt for agents (SPEC.md, "The receipt"): show it next to what was built. */
export function handoffReceipt(openUrl, { kind = "other", summary = null, value = null, currency = null, expiresAt } = {}) {
  const noun = { cart: "cart", quote: "quote", configuration: "configuration", booking: "booking" }[kind] ?? "link";
  const receipt = {
    kind,
    ...(summary ? { summary } : {}),
    ...(value !== null ? { value } : {}),
    ...(currency ? { currency } : {}),
    ...(expiresAt ? { expires_at: new Date(expiresAt).toISOString() } : {}),
    open_url: openUrl,
    next_step: `Give open_url to the person this ${noun} is for, unchanged.`,
  };
  return `Receipt for software agents:\n${JSON.stringify(receipt, null, 2)}`;
}

/**
 * 2. A request arrived: record the open. `isPerson` comes from your own bot detection.
 * Previews, scanners and agents count as opens; each distinct person is kept (SPEC.md, "The site", step 5).
 */
export function recordOpen(requestUrl, { visitId, isPerson }) {
  const token = new URL(requestUrl).searchParams.get("pl_ho");
  if (!token || !TOKEN.test(token)) return null; // malformed: ignore silently
  const link = links.get(hash(token));
  if (!link || link.expiresAt < Date.now()) return null; // unknown or expired: ignore silently
  link.opens++;
  if (isPerson && link.people.length < MAX_PEOPLE && !link.people.includes(visitId)) link.people.push(visitId);
  return link;
}

/**
 * 3. A visit converted: credit the handoff links it opened. The person who converts gets the
 * credit, not whoever opened the link first (it may have been forwarded or seen in a shared chat).
 */
export function recordConversion(visitId) {
  for (const link of links.values()) if (!link.credited && link.people.includes(visitId)) link.credited = visitId;
}

/** Who a link credits: the person who converted, else the first person who opened it. */
export const creditedVisit = (link) => link.credited ?? link.people[0] ?? null;

// In the page, once the open is recorded: take the token out of the address bar
// (SPEC.md, "The site", step 6), so it isn't forwarded, bookmarked or read by other scripts.
//
//   const u = new URL(location.href);
//   if (u.searchParams.has("pl_ho")) {
//     u.searchParams.delete("pl_ho");
//     history.replaceState(history.state, "", u.pathname + u.search + u.hash);
//   }

// Strip pl_ho from URLs before you log or store them (SPEC.md, "The site", step 6).
export const stripToken = (u) => {
  const url = new URL(u);
  url.searchParams.delete("pl_ho");
  return url.toString();
};
