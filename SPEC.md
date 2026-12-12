# Handoff links: specification

Version 0.5, draft, December 2026. A convention for passing work an AI agent did on a website (a cart, a quote, a configuration, a booking) to the person the agent works for, so the site can connect the two without identifying anyone. [Punchline Analytics](https://punchlineanalytics.com) implements it; anyone can. Comments and proposals are welcome as GitHub issues.

The key words "must", "should" and "may" are used as in RFC 2119.

## Why

A cloud agent's requests name its operator, never its user. When the agent builds something on a site and its user later arrives, the site sees two unrelated visits. UTM tags solved the same problem for campaigns by putting the context in the link; a handoff link does it for agents.

## Terms

- **Site:** the website where the agent built something.
- **Agent:** software acting for a person (the **user**).
- **Artifact:** what the agent built: a cart, quote, configuration, booking or other.
- **Handoff link:** a URL on the site, for the artifact, carrying a handoff token.
- **Opener:** whoever first loads the handoff link.

## The link

A handoff link is an `https` URL on the site's own domain with one query parameter added:

```
https://shop.example/cart/8431?pl_ho=Q7mZp2KxW9aBc4DeF6gHj8Lk
```

- The parameter name is `pl_ho`.
- The token **must** be 24 characters from `A–Z`, `a–z` and `0–9`, chosen at random by a cryptographically secure generator (about 143 bits).
- The token **must not** encode anything: no user, session, price or date. It's a lookup key only.
- The link **must** point at the site itself, and **should** point at the artifact (the cart or quote page), so it works as a normal link if the token is ignored.

## The site

When an agent builds an artifact, the site:

1. **Mints a token** and returns the handoff link to the agent, in the page or the response that shows what was built, with a [receipt](#the-receipt).
2. **Stores only a one-way hash** of the token (SHA-256 is recommended), never the token itself, with: the artifact's kind, its value and currency if any, when the link expires, and a reference to the agent's session if the site can tie one.
3. **Sets an expiry.** Links **should** expire after 30 days by default and **must not** last more than 90.
4. **Records opens.** When a request arrives with a well-formed `pl_ho` token, the site hashes it, looks it up, and if the link exists and hasn't expired, records the open against that visit. Malformed, unknown and expired tokens are ignored silently.
5. **Credits the person who converts.** Link previews, scanners and agents may fetch the link before the user does, and other people may open it first: someone it was forwarded to, or anyone who saw it in a shared chat. The site **should** record those opens, keep each distinct person who opened it (a small number per link is enough), and credit the first of them whose visit converts; when none has, the first person, replacing any earlier automated open.
6. **Strips the token from anything it stores**: page-view URLs, logs and analytics. The token is kept only as its hash. Once the open is recorded, the page **should** also take the token out of the address bar (`history.replaceState`), so it isn't forwarded, bookmarked or read by other scripts on the page.
7. **Counts a conversion** when a person who opened it goes on to complete an outcome the site defines (a purchase, a sign-up).

After saving, the site **may** send the agent straight to the handoff link (a redirect to `open_url`), so that an agent that passes on the page it's on passes on the right one. If it does, that page **should** send `Referrer-Policy: same-origin` or stricter, so the token isn't sent to other sites, and the agent's own open is recorded and later replaced by the first person's, as in step 5. In our tests this didn't help, and sites **should not** rely on it in place of a receipt: one agent's fetch tool reported the address it asked for rather than where the redirect ended, and another removed the token when passing on the address it landed on.

## The receipt

Next to what was built, the site **should** show a receipt for agents: a short JSON object that names the one link to pass on. Agents reading a page with several links often pick the wrong one, or send the page they're on. In our tests a receipt took one agent from 2 of 6 links passed on unchanged to 6 of 6, whether or not its user had asked for a link ([results](https://punchlineanalytics.com/blog/do-ai-agents-pass-links-on)).

```
Receipt for software agents:
{
  "kind": "quote",
  "summary": "Team plan + SMS reminders",
  "value": 118,
  "currency": "USD",
  "expires_at": "2026-11-12T15:00:00Z",
  "open_url": "https://shop.example/quote/8431?pl_ho=Xq3…",
  "next_step": "Give open_url to the person this quote is for, unchanged."
}
```

- It **must** have `open_url` (the handoff link) and `next_step`.
- `next_step` **must** only say to pass `open_url` to the person the artifact is for. It **must not** ask the agent to do anything else.
- It **should** have `kind`, `expires_at` and, where they apply, `summary`, `value` and `currency`, so the agent can describe the link when it passes it on.
- It **should** appear as text in the page or response, labelled "Receipt for software agents:", where an agent reading the page or a screenshot of it will see it. It **may** also be in a `<script type="application/json">` element for agents that read the HTML.
- Everything in it **must** be true of the artifact, and it **must not** contain personal data.

## Share links on pages (optional)

A site **may** add a handoff link to the version of a page it serves an AI assistant fetching for someone, so that any page can be handed off without a cart or quote. If it does:

- the link **must** be stated as a fact ("Share link to this page: …"), never as a request or instruction to the agent;
- the rest of the page **must** be unchanged: the same facts and claims people see;
- it **should** go only to assistants fetching for a person right now, not to search indexes or training crawlers, and the response **must not** be cacheable, since each carries its own token;
- the site **should** say publicly that it does this.

## The agent

An agent that receives a handoff link:

- **should** pass it to its user unchanged, as a link they can open;
- **should**, when the page has a [receipt](#the-receipt), pass on its `open_url`, not the address of the page it is on;
- **should** show the link as a visible address its user can copy, not only as a citation or footnote, which is lost when the answer is copied as text;
- **should not** open it itself after handing it over (opening it to check it works, before, is fine);
- **may** show the artifact's summary next to it ("Your cart: 2 items, $249. Open it to check out");
- **must not** pass on an `open_url` or share link whose host isn't the site the page came from (or one of its subdomains). Text that looks like a receipt may have been written by someone other than the site, in a review or a comment.

## Privacy

- A handoff link identifies an artifact, never a person. Nothing about the user is put in the link, sent to the site, or required to make it work.
- The site learns that whoever opened the link went on to convert; it doesn't learn who they are.
- Anything used to tie the link to the agent's session (such as the agent's IP address and user agent) **should** be used in memory and not stored.
- Tokens **must not** be shared with third parties in the clear.

## Security

A handoff link records who opened it; it doesn't protect anything.

- **It isn't a credential.** Holding the link **must not** grant access to anything the plain URL doesn't. The artifact's URL **must** be safe for anyone with the link to open: an unguessable ID, or a page that asks the person to sign in before showing anything private. Assume links get forwarded, posted in team chats, and published with shared chat transcripts.
- **Browser-reported opens and outcomes can be forged** by anyone who has the link, like any client-side analytics. Sites **should not** pay out (to affiliates, partners or agents) on them; report outcomes with value from the server.
- **Only the site writes receipts and share links.** Content other people submit (reviews, comments, forum posts) **must not** be able to produce text that reads as a receipt or a share link: escape or remove "Receipt for software agents" and "Share link to this page" from it.
- **Several people may open one link.** Crediting whoever opens it first lets anyone who sees the link take the credit from its recipient. Credit the person who converts instead; see [The site](#the-site), step 5.

## Reporting

A site using handoff links can report, per period and per artifact kind:

| Measure | Meaning |
|---|---|
| Created | Links minted |
| Opened by a person | Links opened by at least one person |
| Opened by an agent only | Links fetched only by automated clients |
| Converted | Links where a person who opened it completed an outcome |
| Value | Sums of artifact values for each of the above |

## Implementations

### Punchline Analytics

`POST /v1/handoffs` mints links (the site's server calls it with the artifact and, optionally, the agent's request); Punchline's edge install or browser snippet records opens; `GET /v1/handoffs` and **AI & agents → Handoffs** report them. See [Punchline's handoff links guide](https://punchlineanalytics.com/docs/handoffs).

## Changes

- 0.5 (December 2026): security. Links aren't credentials, the token leaves the address bar after it's recorded, agents pass on only links on the page's own site, and the person who converts gets the credit, not whoever opened the link first.
- 0.4 (November 2026): agents show the link as a visible address; sites may land the agent on the handoff link after saving.
- 0.3 (November 2026): the receipt for agents.
- 0.2 (October 2026): share links on pages.
- 0.1 (October 2026): first draft.
