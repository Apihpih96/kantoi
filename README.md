# Kantoi! 🚨 — *caught red-handed*

**Forward a dodgy WhatsApp or SMS. Kantoi! catches the scammer, tells you what to do in words your auntie understands, writes your report for 997, and gives you a link-free warning card for the family group (in BM, English and 中文).**

Built for **OpenServ SERV Hackathon 02, Expansion Round: Graph Sharding**. Kantoi! is **three SERV graphs chained together**. Each one is sharded so that **code does the deterministic work**, **Jev makes the pick-from-a-list decisions**, and **LLM agents only write**, each on the smallest model that can do its job.

> Scams are one of Malaysia's most common everyday crimes, and they follow a pattern: fake Poslaju fees, "Inspektor from Bukit Aman", Maybank2u TAC phishing, LHDN refunds, "like video RM800/day" jobs, USDT signal groups, oil-rig sweethearts, Shopee lucky draws. Patterns are what code is good at. Kantoi! saves the model calls for the parts that need judgement or a human voice.

---

## The three graphs

```
            ┌──────────────── Graph 1 · KANTOI SCAN ─────────────────┐
message ──▶ │ 9 SCRIPT ─▶ JEV scam-type ─▶ JEV risk-tier ─▶ AGENT explain │──▶ verdict
            └────────────────────────────────────────────────────────┘
                     │ code router: SELAMAT? stop here ($0 extra)
          ┌──────────┴───────────┐
          ▼                      ▼
 Graph 2 · LAPOR            Graph 3 · KONGSI
 signals ▶ JEV route ▶      sanitize ▶ JEV banter-gate ▶
 guardrail ▶ evidence ▶     AGENT trilingual card ▶
 AGENT summary (+shadow) ▶  strip links/PII + clamp ▶ WhatsApp text
 report.md                  + "Balas Pakcik" 🧓
```

Full diagrams: `graphs/0-pipeline.mmd`, `graphs/1-kantoi-scan.mmd`, `graphs/2-lapor.mmd`, `graphs/3-kongsi.mmd`.
Console prompts (paste into Graph Sharding): `graphs/1-kantoi-scan.prompt.md`, `graphs/2-lapor.prompt.md`, `graphs/3-kongsi.prompt.md`.

| Graph | What it does | Nodes |
|---|---|---|
| **1 · Kantoi Scan** | Pulls out every URL, lookalike domain, phone number (+60 vs foreign), bank account, RM amount, .apk and scare word (BM/EN/中文), scores the message 0–100, classifies the scam, decides the risk tier, and explains it | 9 Script · 2 Jev · 1 Agent |
| **2 · Lapor** | Turns the verdict and "what happened to you" into a route (call 997 now / call bank / report & block / ignore) and a ready-to-file report with a Semak Mule checklist | 4 Script · 1 Jev · 1 Agent |
| **3 · Kongsi** | Writes a forwardable family-group warning in BM / EN / 中文 with no links, numbers or names, plus an optional cheeky reply that wastes the scammer's time | 4 Script · 1 Jev · 1 Agent |

A full scam run fires **24 nodes: 17 Script, 4 Decision, 3 Agent**. A legit message stops after Graph 1, so the only paid calls are 2 Jev and 1 small agent.

---

## Node-by-node: why code, why Jev, why which model

| # | Node | Type | Model | Why this type |
|---|---|---|---|---|
| 1.1 | `normalize` | SCRIPT | — | Unicode NFKC and zero-width stripping are deterministic. Scammers insert zero-width characters to dodge filters |
| 1.2 | `extract_urls_lookalikes` | SCRIPT | — | Hostname parsing, an official-domain allowlist, homoglyph undo (rn→m, 0→o) and edit distance are exact string work. An LLM would miss `rnaybank2u` some of the time |
| 1.3 | `detect_apk` | SCRIPT | — | A regex. `.apk` is the strongest malware signal in Malaysian scams |
| 1.4 | `extract_phones_accounts` | SCRIPT | — | +60 vs foreign country codes, 1-300 hotlines, bank account by nearby bank word, MyKad 6-2-4 shape. These are rules |
| 1.5 | `extract_rm_amounts` | SCRIPT | — | `RM1,286.40`, `RM2k`, `500 ringgit`, `令吉`, USDT. Parsing, not thinking |
| 1.6 | `scan_scare_words_bm_en_zh` | SCRIPT | — | A fixed trilingual lexicon (urgency / threat / credential / secrecy / lure / romance), with a negation rule so "never share your PIN" is not counted |
| 1.7 | `red_flag_score` | SCRIPT | — | Weighted sum that can be audited. Every point has a human-readable reason shown in the UI |
| 1.8 | `decide_scam_type` | **DECISION·JEV** | Jev (local emulation: `gpt-6-luna` + enum schema) | Picks 1 of 9 fixed types with confidence. This is classification, so it goes to Jev, not an essay |
| 1.9 | `decide_risk_tier` | **DECISION·JEV** | Jev (local: `gpt-6-luna`) | Picks SELAMAT / HATI_HATI / BAHAYA with confidence |
| 1.10 | `tier_guardrail` | SCRIPT | — | Hard floors the model cannot override: .apk, a TAC/OTP request or a lookalike domain always means BAHAYA, and so does a prize you must pay a fee to claim (advance-fee); a known scam script is BAHAYA when the type model is ≥ 0.9 confident, the rules independently pick the same type and the score is ≥ 30; money asked into a personal bank account is at least HATI_HATI |
| 1.11 | `explain_bm_en` | **AGENT** | `gpt-6-luna` (small) | Short, bounded writing from given facts. Needs a voice, not deep reasoning |
| 1.12 | `format_verdict` | SCRIPT | — | Templating |
| 2.1 | `situation_signals` | SCRIPT | — | Checkboxes plus keyword parsing ("dah transfer", "已转账"), and hours since transfer |
| 2.2 | `decide_route` | **DECISION·JEV** | Jev (local: `gpt-6-luna`) | Picks 1 of 4 routes from messy free-text descriptions of what happened |
| 2.3 | `route_guardrail` | SCRIPT | — | "Money moved ⇒ call 997" is never left to a model |
| 2.4 | `build_evidence_pack` | SCRIPT | — | Copies identifiers verbatim, defangs links, builds the Semak Mule checklist |
| 2.5 | `write_incident_summary` | **AGENT** | `gpt-6-luna` + `serv_shadow_agent` | A first-person statement in BM + EN. The shadow agent checks that every number and amount is copied exactly, because a wrong digit here costs real money |
| 2.6 | `format_report` | SCRIPT | — | Markdown report with the action steps for the route |
| 3.1 | `sanitize_facts` | SCRIPT | — | Converts the red flags into generic trilingual phrases and drops every identifier before any LLM sees them |
| 3.2 | `banter_precheck` | SCRIPT | — | Skips the Jev call entirely when the user opted out or the message is not a scam |
| 3.3 | `decide_banter_gate` | **DECISION·JEV** | Jev (local: `gpt-6-luna`) | OK_TO_REPLY / DO_NOT_REPLY. No joke replies to police-threat or love scams, or when the scammer holds the user's IC |
| 3.4 | `write_warning_card` | **AGENT** | `gpt-5.4-mini` (larger) | Tone in three languages at once (caring cousin, a little funny, never mocking victims) plus comedy for Balas Pakcik. The one place the bigger model pays for itself |
| 3.5 | `enforce_length_strip_links` | SCRIPT | — | Rules the copy must obey: no URLs or domains, no 7+ digit runs, no IC numbers or emails, ≤420 characters per card. Code checks them so the model doesn't have to promise |
| 3.6 | `format_whatsapp` | SCRIPT | — | Templating |

**SERV Tools used:** `serv_prompt_guard` on every node that reads raw scam text (scammers can write prompt injections too), and `serv_shadow_agent` on the report summary.

### Models chosen (from the [SERV catalog](https://docs.openserv.ai/serv-reasoning/models.md), prices per 1M tokens in/out)

| Role | Model | Price | Why |
|---|---|---|---|
| Small agent + Jev emulation | `gpt-6-luna` | $0.13 / $0.65 | One of the cheapest OpenAI models in the catalog, with a 1M context. Handles bounded classification and short explanations |
| Large agent | `gpt-5.4-mini` | $1.00 / $6.00 | Better tone and Chinese/Malay fluency for the copy people actually forward |
| Decision nodes in the console | **Jev** | — | Graph Sharding assigns Jev to Decision nodes automatically |

All three can be overridden: `KANTOI_SMALL_MODEL`, `KANTOI_LARGE_MODEL`, `KANTOI_DECISION_MODEL`.

### Cost per run (estimate)

Token counts are estimated from the real prompts and a real sample input (`/4` characters per token). Catalog prices include SERV Reasoning. Hidden reasoning tokens are not included.

| Node | Model | In tok | Out tok | Cost |
|---|---|---|---|---|
| decide_scam_type | gpt-6-luna | ~620 | ~40 | $0.00011 |
| decide_risk_tier | gpt-6-luna | ~410 | ~20 | $0.00007 |
| explain_bm_en | gpt-6-luna | ~370 | ~260 | $0.00022 |
| decide_route | gpt-6-luna | ~450 | ~20 | $0.00007 |
| write_incident_summary (×2 with shadow agent) | gpt-6-luna | ~1200 | ~760 | $0.00065 |
| decide_banter_gate | gpt-6-luna | ~250 | ~20 | $0.00005 |
| write_warning_card | gpt-5.4-mini | ~460 | ~420 | $0.00298 |
| **Full scam run, 3 graphs** | | | | **≈ $0.004** |
| Legit message (Graph 1 only) | | | | **≈ $0.0004** |
| Same 7 calls all on `gpt-5.4` | | | | ≈ $0.043 (~10× more) |

17 of the 24 nodes cost **$0**. About 70% of a scam run's spend goes to the single node where tone matters, which is where it should go. In live mode the real per-node cost (from `usage`) is printed in the trace.

---

## Setup

```bash
cd kantoi
npm install            # no runtime dependencies (Node 18, 20 or 22)
npm test               # 54 tests, fully offline (incl. adversarial inputs, HTTP server, fake-SERV error paths, regressions)
node src/cli.js --samples
node src/cli.js --sample parcel-poslaju
node src/cli.js "Tahniah! Anda menang RM5,000. Bayar yuran RM99 ke akaun CIMB 8001 2345 6789"
node src/cli.js --sample macau-police --paid 3000 --bank Maybank --report   # Lapor report as Markdown
npm start              # web demo → http://localhost:8787  (HOST=0.0.0.0 to open it to your network)
```

**Live mode:** `export SERV_API_KEY=...` or put it in `.env` (create the key in console.openserv.ai). The client is a zero-dependency `fetch` to `POST https://inference-api.openserv.ai/v1/chat/completions`, the same OpenAI-compatible body the OpenAI SDK sends: a system prompt on every request, `response_format: { type: "json_schema", json_schema: { strict: true, … } }` on every node, and SERV Tools declared in `tools`. Every reply is checked against its schema before a node uses it. Transient errors (429/5xx, timeouts) are retried once. Behind an HTTP proxy, Node's `fetch` ignores `HTTPS_PROXY` unless you run with `NODE_USE_ENV_PROXY=1` (Node 22.21+); otherwise the calls skip the proxy and fail, every node falls back to the rule-based answer, and `--samples` reports how many fell back and why (exit code 1).

**Offline mode:** without `SERV_API_KEY` (or with `KANTOI_OFFLINE=1`), every Script node runs for real. Decision and Agent nodes return rule-derived mocks: each string is prefixed `[MOCK]`, and each trace entry is flagged `mocked: true`. If a live call fails (HTTP error, non-JSON body, prompt-guard refusal, or a reply that does not match the schema), the node falls back the same way and is flagged `FALLBACK` with the reason. Set `KANTOI_STRICT=1` to fail visibly instead.

### Files

```
src/
  serv.js            SERV client (fetch, JSON schema + reply validation, prompt guard, shadow agent, offline mock)
  env.js             loads .env (no dependency)
  models.js          model routing + price table + cost from usage
  runtime.js         tiny graph runtime + trace (node id, type, model, ms, cost, mock flag)
  lib/extract.js     all Graph-1 SCRIPT functions
  lib/lexicon.js     scam types, BM/EN/中文 lexicon, brand ↔ official-domain table
  lib/mocks.js       clearly-marked offline outputs
  graphs/scan.js     Graph 1      graphs/lapor.js   Graph 2      graphs/kongsi.js   Graph 3
  pipeline.js        chains the graphs with a code router
  cli.js · server.js
public/index.html    single-file web demo
graphs/              console prompts + Mermaid diagrams
samples/samples.json 9 scam + 2 legit messages (fake data only)
test/              kantoi (core) · adversarial · regressions · server (HTTP) · serv-client (fake SERV: request shape + error paths)
```

---

## How to run it in the SERV console with Graph Sharding

1. Sign in at **console.openserv.ai**, add a little credit and create an API key ([guide](https://docs.openserv.ai/serv-reasoning/tutorials/credits-and-api-keys.md)).
2. Open **Graph Sharding** (SERV v3 beta, in the console) and create a new graph called **Kantoi Scan**. Exact menu names may differ in the beta.
3. Paste the text between the lines in `graphs/1-kantoi-scan.prompt.md` as the system prompt and compile it. SERV turns the English into a Mermaid reasoning graph and shards it.
4. Check the shards against `graphs/1-kantoi-scan.mmd`: steps 1–6, 9 and 11 should be **Script**, steps 7–8 **Decision (Jev)**, and step 10 an **Agent** on a small model. If a step lands on the wrong type, make its wording more explicit ("choose exactly one from this fixed list" pushes a step to Jev; "compute / extract / format" pushes it to Script) and recompile.
5. Run it on a few messages from `samples/samples.json` and screenshot the graph and a run.
6. Repeat for **Lapor** (`2-lapor.prompt.md`) and **Kongsi** (`3-kongsi.prompt.md`). Set the Kongsi agent to the larger model if the console lets you pick.
7. **Chain them.** Feed Kantoi Scan's JSON output in as the input to Lapor and Kongsi (if the console supports graph-to-graph wiring, connect them; otherwise run them in sequence with the JSON pasted in). That's the multi-graph bonus.
8. Screenshot the console showing all three graphs and the submission. These go into `X_POST.md`.

The local code mirrors the console graphs one-to-one, using the same node ids, the same step order and the same fixed option lists. The demo and the console tell the same story.

---

## Facts Kantoi! cites (checked 5 Dec 2026)

- **NSRC 997**: National Scam Response Centre hotline, open 24 hours daily. Call within 24 hours of finding out you were scammed. [malaysia.gov.my](https://www.malaysia.gov.my/en/topics/nsrc-997-hotline) · it has run 24/7 from MCMC Cyberjaya since 3 Mar 2026 ([Malay Mail](https://www.malaymail.com/news/malaysia/2026/03/03/call-997-right-away-if-you-suspect-a-scam-fahmi-tells-malaysians/211156)). Some bank/BNM FAQ pages still say 8am–8pm, so Kantoi also tells users to call their bank's 24-hour hotline.
- **Semak Mule**: run by PDRM's Commercial Crime Investigation Department at [semakmule.rmp.gov.my](https://semakmule.rmp.gov.my). Checks a bank account number, phone number or company name against police reports. "No record" does not mean safe ([gov portal](https://www.malaysia.gov.my/en/topics/scammer-account-verification-portal)). Kantoi tells users to type the address themselves, never to tap a link.

## Safety notes

- Samples use fake numbers and made-up lookalike domains. Kantoi never opens, fetches or follows any link in a message.
- The Kongsi output is checked by code and contains no links or identifiers.
- Balas Pakcik is optional, gated by Jev and by code, and comes with a reminder that any reply tells the scammer your number is active.
- Kantoi is a helper, not a guarantee. If money has moved, call 997 and your bank first.

MIT licence.
