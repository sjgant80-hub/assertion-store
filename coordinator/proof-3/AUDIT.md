# The audit of the test questions, done before anything was read

The questions were opened on 25 December 2026 at 17:49 UTC, after the claims, the rule, the judge, the kernels and the
new reader were public (commit `9fdaf25`, 17:48 UTC). The coordinator had answered none of them when this was written.

- **They are the locked ones.** All 62 files match `packs/LOCK.json`, byte for byte. The lock was public (commit
  `8c8aa68`, 12:31 UTC) before the first of the reader's new lessons was written.
- **By program** (`packs/check.mjs`, run again on every push). Every answer line stands in its file word for word and
  holds the words that matter; each pack has 30 questions with an answer and 20 without, in the mix the authors were
  asked for.
- **By hand.** All 300 were read against their packs, and every other line that holds the words, the name or the figure of
  an answer was looked at for one that answers as well. The rule is the earlier rounds': a label changes only where the
  files show it to be wrong. That is a question marked as having no answer whose answer stands in a file, an answer line
  that does not say what was asked, or a second line that says it as well. All 300 of the authors' own labels stand.
  **Two corrections, both a second line added:**
  - *Non-solicit of staff: how long?* (bundle). "Our client is prepared to undertake not to solicit staff for the
    remainder of the 12 month period, without admission of liability." The other side's letter gives the same length for
    the same restriction.
  - *At what age do Rosalind's children take their portion?* (estate). "Until a child reaches 18 the trustees shall hold
    that child's portion and may apply its income for the child's maintenance or education." It is the next clause of the
    same deed.

  One line was weighed and left out. *According to the supplier, why could some rooms not be powered up?* (matter): three
  weeks later the supplier's director puts the delay down to "the School's late groundworks". That is another reason,
  given for the delay and not for the rooms.
- **By a second model.** Mistral Small 24B, which has no part in the engine or in its lessons, was given every line of a
  pack, numbered and with none marked, and asked which lines state the answer, or none. It named the author's line for 144
  of the 180 questions that have one, and no line for 116 of the 120 that do not. Each of its other 40 answers was read by
  hand. 19 say "none" where the answer stands in the file, 17 name lines that do not answer, and 4 name a line where the
  label says there is no answer, and none of those four gives one. So none of them changes a label. Its answers are in
  `packs/second-opinion.json`. The program that sets them beside the labels was mended on the way: it had missed three
  copies of the author's own line, over a clause number, a comma in a figure and a shortened copy.

The locked question files are not edited. The two corrections stand beside them in `packs/corrections.json`, and
`labels.mjs`, pushed with the claims, makes them: it strikes or adds a second line and can do nothing else. Nothing that
answers, judges or counts was written or changed after the questions were opened.

What the authors said when handing the sets over, all of it read again:

- records 6 and estate 5: the second line says it less directly than the first. Both say what was asked, so both stand.
- records 15: worded loosely, so harder to match than most. It stands.
- matter 3: the line also holds a date that a later letter changed. The figure asked for did not change, so it stands.
- bundle, the dispute: the two sides contradict each other, so what one side says is judged by that side's line only.
- bundle 13, one with no answer: a figure could be worked out from the deed, but no line states it.
- estate 20, one with no answer: her age could be guessed from other dates, but no line states it.
- security 18, one with no answer: the rule for a neighbouring kind of password stands in the same section. It is not the
  kind asked about.
