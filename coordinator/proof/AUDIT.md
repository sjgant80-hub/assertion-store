# The audit of the test questions, done before anything was read

The questions were opened on 24 December 2026 at 18:34 UTC, after the rule, the kernels, the judge and the claims were
public (commit `936be40`). The coordinator had answered none of them when this was written.

- **They are the locked ones.** All 33 files match `packs/LOCK.json`, byte for byte.
- **By program** (`packs/check.mjs`). Every answer line stands in its file word for word and holds the words that matter;
  each pack has 30 questions with an answer and 20 without, in the mix the author was asked for.
- **By hand.** All 150 were read against their packs. A label changes only where the files show it to be wrong: a question
  marked as having no answer whose answer stands in a file, an answer line that does not say what was asked, or a second
  line that says it as well. A line that only sets the asker right ("the test was deferred to the autumn") is no answer to
  "when did it take place?", so those labels stand. **Corrections: none.**
- **By a second model.** Qwen2.5 7B, which has no part in the engine, was given every line of a pack, numbered and with
  none marked, and asked which lines state the answer, or none. It named the author's line for 49 of the 90 questions that
  have one, and no line for 47 of the 60 that do not. Each of its other 54 answers was read by hand. 41 miss the author's
  line, and the lines named instead do not answer. 13 name a line where the label says there is no answer, and none of
  those lines gives one. So none of them changes a label. As a reader it is weaker than the test, and the hand reading
  carries this audit. All of its answers are in `packs/second-opinion.json`.

What the author said when handing the set over: two of the questions without an answer are close calls, "How quickly are
complaints from patients answered in writing?" (records) and "Notice the Landlord must give to move the loading door?"
(matter). Both were read again and both stand: the files give a time for complaints from practices, and a notice for moving
parking bays.
