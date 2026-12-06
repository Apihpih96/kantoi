# Submit checklist — SERV Hackathon 02 Expansion Round (Graph Sharding)

**Deadline: 15 Dec 2026** (check the timezone on the hackathon page).

## 1. Code → GitHub
- [ ] Create a public repo, e.g. `github.com/Apihpih96/kantoi`
- [ ] `cd kantoi && git init && git add . && git commit -m "Kantoi! — SERV Graph Sharding scam checker"`. `.gitignore` already excludes `node_modules` and `.env`
- [ ] `git remote add origin … && git push -u origin main`
- [ ] Put the repo URL into `X_POST.md` (`[REPO_URL]`)

## 2. SERV API key (live run)
- [ ] Sign in at console.openserv.ai → add credits → create an API key ([guide](https://docs.openserv.ai/serv-reasoning/tutorials/credits-and-api-keys.md))
- [ ] `cp .env.example .env` and put the key in `SERV_API_KEY=` (or `export SERV_API_KEY=…`; an exported value wins over `.env`)
- [ ] `node src/cli.js --samples` should show no `[MOCK]` or `FALLBACK` in the trace, with 11/11 matching ideally. Note any live misses
- [ ] If a model ID is rejected, set `KANTOI_SMALL_MODEL` / `KANTOI_DECISION_MODEL` (e.g. `gpt-5.4-nano`) or `KANTOI_LARGE_MODEL`
- [ ] `npm start` → run the Poslaju, Macau (tick "already sent money") and 中文 prize samples

## 3. Graph Sharding in the console (this is what's judged)
- [ ] New graph **Kantoi Scan** → paste `graphs/1-kantoi-scan.prompt.md` (the text between the lines) → compile
- [ ] Check the shards against `graphs/1-kantoi-scan.mmd` (Script / Jev / Agent). Reword and recompile any step that lands on the wrong type
- [ ] New graph **Lapor** → `graphs/2-lapor.prompt.md`
- [ ] New graph **Kongsi** → `graphs/3-kongsi.prompt.md`. Pick the larger model for the card agent if the console allows it
- [ ] Chain them: Scan output → Lapor and Kongsi input (multi-graph bonus)
- [ ] Run each graph on 2–3 samples from `samples/samples.json`
- [ ] Submit the graphs in the console

## 4. Screenshots (shot-list in `X_POST.md`)
- [ ] Prompt pasted in Graph Sharding
- [ ] Compiled graph with node types visible
- [ ] All three graphs or the chain
- [ ] Graph submission screen
- [ ] Web demo verdict stamp + trace panel
- [ ] Optional: a 30–60s screen recording of the web demo

## 5. Post on X
- [ ] Post the thread in `X_POST.md`, tag @openservai, attach the screenshots
- [ ] Copy the post URL

## 6. Submit the form
- [ ] Hackathon submission form: repo URL, X post URL, console graph names, a one-line pitch:
  *"Kantoi! — Malaysian scam checker: 3 chained SERV graphs, 24 nodes (17 code / 4 Jev / 3 agents), ≈$0.004 per full run."*

## Nice-to-haves if there's time
- [ ] Record the live per-node cost from the trace and put the real number in the README cost table
- [ ] Add more samples (Telegram job scams, fake JPJ saman, "mak, ni nombor baru saya" impersonation)
