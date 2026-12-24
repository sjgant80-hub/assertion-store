# The audit of the test questions, done before anything was read

The questions were opened on 24 December 2026 at 20:21 UTC, after the claims, the rule, the judge and the kernels were
public (commit `a854d62`, 20:14 UTC). The coordinator had answered none of them when this was written.

- **They are the locked ones.** All 66 files match `packs/LOCK.json`, byte for byte. The lock was public (commit
  `0418c56`) before the rule and the kernels were.
- **By program** (`packs/check.mjs`, run again on every push). Every answer line stands in its file word for word and
  holds the words that matter; each pack has 30 questions with an answer and 20 without, in the mix the authors were
  asked for.
- **By hand.** All 300 were read against their packs, and every other line was looked at for one that answers as well.
  The rule is round one's: a label changes only where the files show it to be wrong. That is a question marked as having
  no answer whose answer stands in a file, an answer line that does not say what was asked, or a second line that says it
  as well. All 300 of the authors' own labels stand. **Two corrections, both to second lines:**
  - *Which line are nut-containing cheeses cut on?* (records). One line added: "Line 3 runs nut products last in the day,
    followed by a full wet clean." It names the line as well, and comes straight after the author's.
  - *What did the outside expert think was wrong with the plant on the day of the tour?* (matter). One line struck: "His
    headline view is that the plant was running at about 118 per cent of its practical drying capacity during the
    winter." That is his report of five weeks later, and the question asks about the day.
- **By a second model.** Qwen2.5 7B, which has no part in the engine, was given every line of a pack, numbered and with
  none marked, and asked which lines state the answer, or none. It named the author's line for 110 of the 180 questions
  that have one, and no line for 98 of the 120 that do not. Each of its other 92 answers was read by hand. 70 miss the
  author's line: one of them names the line added above, and what the others name instead does not answer. 22 name a line
  where the label says there is no answer, and none of those lines gives one. So none of them changes a label. As a
  reader it is weaker than the test, and the hand reading carries this audit. All of its answers are in
  `packs/second-opinion.json`.

The locked question files are not edited. The two corrections stand beside them in `packs/corrections.json`, and
`labels.mjs` makes them: it strikes or adds a second line and can do nothing else. That file, its tests, the few lines of
`tools/coordinator-proof.mjs` that call it, and round one's checker set to six packs are what was written after the
questions were opened. The claims, the rule, the judge and the kernels are as they were pushed.

What the authors said when handing the sets over, all of it read again:

- records 6 and tender 6: an older figure stands in another file and has been replaced, so only the later line counts.
  They stand.
- tender 4: the line gives one time for two pests, and the time for the other one changed later. The one asked about did
  not, so it stands.
- matter 17: less sure about the second line. It is the one struck above.
- bundle 10 and 13: a second line that could be weighed either way. Both say what was asked, so both stand; the second of
  them says "last week" beside its own date.
- security 9: a table elsewhere names both cities without saying which holds the copies. It does not answer alone, and is
  not a label.
- estate 6 and security 13: the words that matter are only two ("may charge", "shall not"). The judge also asks that an
  answer overlaps the author's line, so they stand.
