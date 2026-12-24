# The coordinator's claims, written down before the run that counts

The coordinator answers a question in four steps, the cheapest first: the record, the small reader, the deeper reader,
a person. This file says what it must do on questions nobody who built it had seen. It is pushed with the rule and the
kernels before the test questions are opened, and sealed with them before they are read (`SEAL.json`), so GitHub's
clock holds the order. A claim that fails stays here, in red.

## What had been seen before writing these

- 474 open questions on law files. The fixed rule stated 212 answers, 203 of them right and 9 wrong, reading 2.5 lines
  a question with the deeper reader. The entropy rule stated 213, 204 right and 9 wrong, at the same cost: a tie.
  Without a ladder, 243 right and 25 wrong at 7 lines a question.
- 56 practice questions on company records and a tender, 36 with an answer and 20 without. The fixed rule stated 30
  answers, all right, and handed all 20 to a person, at 2.1 lines a question.
- With the readers closed, the right line was among the three shown for 85% of 275 open law questions, and for 34 of the
  36 practice ones.

The rule's three numbers (`sure` 0.8, `clear` 1,400,000, `depth` 4) and the entropy rule's (`stream`) were fixed on
those and are in `../ladder.mjs`.

## The test

Three packs of files, a company's records, a lease matter and a tender, each with 30 questions its files answer and 20
they do not. One separate AI author wrote all three, told only the shape of the test: nothing of the engine, its rule, its
practice files or its results. Of each thirty, at least eight use the files' own words, eight use other words and eight
are short. Of each twenty, at least eight are about things the files never mention and eight are near misses. The set was
locked by SHA-256 before any rule was fixed (`packs/LOCK.json`) and has not been opened as this is pushed. Its labels are
then checked by hand and by a second model that has no part in the engine, and every correction is listed in `AUDIT.md`
before anything is read.

Every question goes through `readers.js`, the file the products ship, in real Chrome: the small reader's look, then the
deeper reader on the 7 nearest lines, all kept on file (`readings/`). Each way of answering is worked out from those same
readings by `score.mjs`, so anyone can work the result out again with no model at all. An answer is right when it is a
line of the file the author named, overlaps the author's line and holds the words that matter.

"Without a ladder" means the deeper reader reads the 7 nearest lines for every question and the best line it calls an
answer is stated.

## The claims

- **C1 · It finds what the expensive way finds.** Answers it states right, plus questions where the first line it puts in
  front of a person is the right one: no more than 3 fewer than are right without a ladder.
- **C2 · It is right when it speaks.** At least 93% of the answers it states are right, and fewer are wrong than without a
  ladder.
- **C3 · At half the reading, or less.** The deeper reader reads at most 50% of the lines it reads without a ladder.
- **C4 · It invents nothing.** Every line it states or shows is on its page, word for word. Bar: 0 that are not.
- **C5 · It knows when the files do not say.** At least 90% of the 60 questions with no answer go to a person.
- **C6 · A question is paid for once.** Every answer it states, kept and asked again, comes back from the record with the
  same line and no call to a reader. Bar: all of them, 0 calls.
- **C7 · A changed page is noticed.** With one letter of its line changed on the page, no kept answer is given from the
  record. Bar: 0.
- **C8 · It does not hang on the machine.** Read again in another runtime (`node.mjs`), at least 147 of the 150 questions
  end with the same step and the same line.
- **C9 · Entropy sets the line better than a fixed number.** The entropy rule is no more often wrong, no less often right,
  and either 3 more are right or the deeper reader reads a tenth less. If so it takes over; a tie leaves the fixed rule in
  charge.
- **C10 · Nothing leaves.** Every request the browser makes during the run goes to the page's own address, and none carries
  anything. Bar: 0 and 0.
- **C11 · It helps before anything is downloaded.** With the readers closed, the right line is among the three shown for at
  least 75% of the 90 questions that have one.

The entropy rule is the estate's reading of GEP, by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck
Service LLC.
