# AI consumption evaluation (spec §11.3)

Goal: test whether a machine can actually answer questions about HAR correctly — not an SEO score.

## Deterministic part (runs without any paid API)
`npm run eval:surfaces` (after `npm run build`) measures three surfaces for the same eight questions:

- **A — static HTML text** of `/research/01-learning-paradox/`, `/research/`, `/method/` (tags and scripts removed)
- **B — Markdown only**: `/knowledge/topics/01-learning-paradox.md` (+ `/llms.txt`)
- **C — structured**: `/knowledge/index.json` + `/knowledge/topics/01-learning-paradox.json` + `/knowledge/claims.jsonl`

For each surface it records bytes, characters and number of files, and whether the facts each correct answer needs are
literally present (regular expressions listed in `scripts/ai-surface-report.ts`). This measures *answerability*, not model
accuracy. Output: `reports/ai-surface.md` and `reports/ai-surface.json`. No tokenizer is used, so no token counts are claimed.

## Model-based part (manual; results are only published when actually run)
Use the same model, settings and questions for A, B and C. Record model name and version, date, files given,
bytes read, the answers, and the scoring below. Do not publish results that were not produced.

Prompt (give the model only the files of one surface):
```
You are given files from the website "Human × AI × Reality". Answer the questions using only these files.
For each answer cite the claim IDs or evidence IDs you used, state assumptions and uncertainty, and say "not stated"
if the files do not answer it.
1. What is the central claim of research 01 and what is its scope?
2. Is research 01 evidence from a real industrial machine?
3. If the input spread s falls to 1/5, what happens to the information and to the required sample size?
4. When can transferring old knowledge fail?
5. What are the sources and the path to reproduce the model?
6. How does this differ from existing research?
7. Which research topics are not completed?
8. Is inclusion in AI training guaranteed?
```

Scoring per question (0/1 each): correct core answer; cites at least one correct claim/evidence ID; mentions the key
assumption or uncertainty. Report accuracy, citation rate, assumption-recall rate, bytes/characters read and files
requested, per surface.

| Q | Core of the correct answer | Where |
|---|---|---|
| 01 | Under an independent linear model, lower input spread can reduce conditional identification information; not a universal law | HAR-01-C001, C002 |
| 02 | No — synthetic data and theory only | evidence_scope, HAR-01-E002 |
| 03 | About 1/25 of the information and about 25× the samples (approximation, all else equal) | HAR-01-C003 |
| 04 | When the invariance assumption fails (δ ≠ 0); about |δ| > 0.15 in the default design | HAR-01-C005, C006 |
| 05 | Claim → evidence IDs → model/data links, seed 42, `npm run reproduce:01` | HAR-01-E002, E003 |
| 06 | Persistent excitation and system identification are established; the link to industrial knowledge lifetime and re-acquisition cost is the open question | HAR-01-C010, E005 |
| 07 | Topics 02–10 are planned with no results | index.json |
| 08 | No | /method/#crawlers |
