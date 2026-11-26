# Four Tokens to Find Waldo: Steering Deterministic Visual Search in Frozen VLMs

Official project page (**https://4twaldo.github.io**) for *"Four Tokens to Find Waldo: Steering Deterministic Visual Search in Frozen VLMs"*.

## Highlights
- **Spoiler-Free Human Challenge & Search Paradigm Comparison (`Where is Waldo?`):** Interactive human stopwatch challenge followed by a 3-tab animated comparison (`Off-the-Shelf Models`, `Existing Search Methods`, `Our Method`) on the native `2048 × 834` beach scene.
- **Framework Overview & 4-Token Prefix SFT (`Method`):** Turn-by-turn KV-cache sequence walkthrough (`Propose → Parallel Inspect → Aggregate`) and `20.5 KB` offline SFT overview on a `100%` frozen VLM.
- **5-Task Visual Examples (`Examples`):** Thumbnail-switched 3-turn execution across `UNICBench` (165 strawberry detections), `V* Bench` (relational clue), `HR-Bench 8K` (38 MP native zoom toggle), `VDiff-Bench` (`1 ↔ 2` blink comparator), and `WaldoBench` (bandstand parade).
- **KPI Results & Plug-and-Play Transfer (`Results` & `Plug-and-Play Transfer`):** Interactive benchmark scorecards, latency & `K`-saturation SVG charts, and zero-shot `4B → Gemini 3.1 Pro` crop transfer (`+50.4%` to `+54.6%` on UNICBench Hard).
- **Zero External Dependencies & Strict CSP:** Pure HTML/CSS/SVG (`style-src 'self'; script-src 'self'`).

## Quick Local Preview
```bash
python3 -m http.server 8080 --bind 127.0.0.1
```
Then open `http://127.0.0.1:8080`.

## Updating arXiv Link Once Assigned
In `index.html`:
1. Update `#btn-arxiv` `href` (inside `.action-bar`) to your live `https://arxiv.org/abs/XXXX.XXXXX` URL.
2. Update `#bibtex-code` with the assigned `arXiv:XXXX.XXXXX` identifier.
