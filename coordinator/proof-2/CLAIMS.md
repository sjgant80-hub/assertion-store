# The coordinator's claims, round two, written down before the run that counts

The coordinator answers a question in four steps, the cheapest first: the record, the small reader, the deeper reader,
a person. Round one (`../proof/`) held it to eleven claims on 150 questions. Eight passed and three are red. This round
mends the causes of the three, asks twice as many questions, and holds it to more. This file is pushed with the rule and
the kernels before the test questions are opened, and sealed with them before they are read (`SEAL.json`), so GitHub's
clock holds the order. A claim that fails stays here, in red.

## What round one got wrong, and what was changed

| red in round one | why | what was changed |
|---|---|---|
| C2: 51 of 57 answers right, 89.5% against a bar of 93% | a line could be stated on the small reader's word alone, and nobody looked whether it held the kind of thing asked for | the small reader no longer answers: nothing is stated without the deeper reader's yes. A line that cannot be the answer (no amount where an amount is asked for, the top of an email, a form with its blanks still open) is left out before anything is read: `../kind.mjs` |
| C9: the entropy rule tied with the fixed one | it was given a single number to weigh | it weighs how far words, meaning and the small reader's own choice agree on a line, and how open the scores of the lines read so far leave the choice: `../ladder.mjs` |
| C11: with the readers closed, the right line among the three shown for 65 of 90, 72.2% against a bar of 75% | it looked for the question's own words and nothing else | it also looks for other words that say the same, and for the kind of thing asked for: `../other.mjs`, `../kind.mjs` |

## What had been seen before writing these

680 questions, all of them open: 474 on law files, 56 practice ones, and the 150 of round one.

| | stated right | stated wrong | lines read by the deeper reader |
|---|---|---|---|
| the entropy rule | 285 | 4 | 2,171 |
| the fixed rule | 283 | 9 | 1,877 |

On the 150 of round one alone: 50 right and 3 wrong with the entropy rule, 48 and 3 with the fixed one. The entropy rule
gave or showed the right line for 378 of the 401 questions that have one. With the readers closed the right line was among
the three shown for 253 of 275 law questions, 35 of 36 practice ones and 72 of the 90 of round one.

The numbers of both rules are in `../ladder.mjs`. Both were set on these same 680 questions by the same price: a wrong
answer costs five right ones.

## The test

Six packs of files, each with 30 questions its files answer and 20 they do not: 300 questions, 180 with an answer and 120
without. Two AI authors, each on its own, wrote three packs. They were told the shape of the test and nothing of the
engine, its rule, its practice files or its results. The files were locked by SHA-256 and the lock was pushed
(`packs/LOCK.json`, commit `0418c56`) before the rule and the kernels were, and they have not been opened as this is
pushed. Their labels are then checked by hand and by a second model that has no part in the engine, and every correction
is listed in `AUDIT.md` before anything is read.

Every question goes through `readers.js`, the file the products ship, in real Chrome: the small reader's look, then the
deeper reader on the 7 nearest lines and on the 4 likeliest, all kept on file (`readings/`). Each way of answering is
worked out from those same readings by `score.mjs`, so anyone can work the result out again with no model at all. An
answer is right when it is a line of the file the author named, overlaps the author's line and holds the words that
matter. "Without a ladder" means the deeper reader reads the 7 nearest lines for every question and the best line it calls
an answer is stated.

Two rules are put to the test, the entropy rule and the fixed one. C9 says which of them is in charge, and every other
claim is ruled on that one. Both tallies are in `run.json`.

## The claims

- **C1 · It finds what the expensive way finds.** Answers it states right, plus questions where the first line it puts in
  front of a person is the right one: no fewer than are right without a ladder.
- **C2 · It is right when it speaks.** At least 93% of the answers it states are right, and fewer are wrong than without a
  ladder.
- **C3 · At half the reading, or less.** The deeper reader reads at most 50% of the lines it reads without a ladder.
- **C4 · It invents nothing.** Every line it states or shows is on its page, word for word. Bar: 0 that are not.
- **C5 · It knows when the files do not say.** At least 90% of the 120 questions with no answer go to a person.
- **C6 · A question is paid for once.** Every answer it states, kept and asked again, comes back from the record with the
  same line and no call to a reader. Bar: all of them, 0 calls.
- **C7 · A changed page is noticed.** With one letter of its line changed on the page, no kept answer is given from the
  record. Bar: 0.
- **C8 · It does not hang on the machine.** Read again in another runtime (`node.mjs`), at least 294 of the 300 questions
  end with the same step and the same line.
- **C9 · Entropy beats a fixed line.** Count one for each right answer and take five off for each wrong one: the entropy
  rule comes out at least 5 ahead of the fixed rule. If so it is in charge; anything less leaves the fixed rule in charge.
- **C10 · Nothing leaves.** Every request the browser makes during the run goes to the page's own address, and none carries
  anything. Bar: 0 and 0.
- **C11 · It helps before anything is downloaded.** With the readers closed, the right line is among the three shown for at
  least 75% of the 180 questions that have one.
- **C12 · Nearly always, the right line is in front of you.** It gives the right line or shows it to a person, among three
  at most, for at least 88% of the 180 questions that have one.

The entropy rule is the estate's reading of GEP, by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck
Service LLC.
