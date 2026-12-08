# X thread — Kantoi! × SERV Graph Sharding

Character counts are kept under 280 per post. Swap `https://github.com/Apihpih96/kantoi` and attach the screenshots listed under each post.

---

**1/4**

Your mak gets a "Poslaju" SMS: pay RM2.50 or the parcel goes back. 📦

Kantoi! (Malay for "caught red-handed") checks it, explains it in BM/EN, writes the 997 report and makes a link-free warning for the family group.

Built on @openservai Graph Sharding 🧵

📸 *Attach: web demo with the red KANTOI! stamp on the Poslaju sample (`npm start`, click the first sample chip, then SEMAK).*

---

**2/4**

Graph Sharding: write the workflow in English, SERV compiles it to a graph and shards it into:

⚙️ Script = real code
🎯 Decision = Jev picks from a fixed list + confidence
🧠 Agent = a constrained LLM call, model chosen per node

Code where possible, LLM only where needed.

📸 *Attach: SERV console showing the "Kantoi Scan" English prompt next to the compiled Mermaid graph.*

---

**3/4**

Kantoi! is 3 chained graphs, 25 nodes:

1️⃣ Scan: 10 Script (lookalike domains like rnaybank2u, +60 vs foreign numbers, RM, .apk, BM/EN/中文 scare words) → 2 Jev → 1 small agent
2️⃣ Lapor: Jev routes "call 997 now?"
3️⃣ Kongsi: bigger model for tone

📸 *Attach: console graph view with Script / Decision / Agent nodes visible (Kantoi Scan), plus the Lapor and Kongsi graphs side by side.*

---

**4/4**

18 of 25 nodes cost $0. A full run is ≈$0.004 vs ≈$0.04 with everything on a big model.

Code guardrails always win: money sent → 997, .apk → BAHAYA.

Bonus: Balas Pakcik 🧓 replies to the scammer about his three serama chickens.

https://github.com/Apihpih96/kantoi #SERVHackathon

📸 *Attach: screenshot of the graph submission in the console + the trace panel from the demo (node pills firing).*

---

### Alt single post (if a thread isn't wanted)

Kantoi! 🚨 checks Malaysian scam SMS with @openservai Graph Sharding: 3 chained graphs, 24 nodes. Code extracts lookalike domains, numbers, RM and .apk; Jev picks scam type, risk and the 997 route; small/large agents only write. 17/24 nodes cost $0. https://github.com/Apihpih96/kantoi

### Screenshot shot-list
1. `console-scan-prompt.png`: the English system prompt pasted into Graph Sharding
2. `console-scan-graph.png`: the compiled graph with node types visible
3. `console-three-graphs.png`: Kantoi Scan, Lapor and Kongsi listed or chained
4. `console-submission.png`: the graph submission screen
5. `demo-stamp.png`: the web demo verdict with the KANTOI! stamp
6. `demo-trace.png`: the demo's Graph Sharding trace panel
