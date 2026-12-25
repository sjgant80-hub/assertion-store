# The coordinator's claims, round three, written down before the run that counts

The coordinator answers a question in four steps, the quickest first: the record, the small reader, the deeper reader,
a person. Round two (`../proof-2/`) held it to twelve claims on 300 questions. Nine passed and three are red. This round
mends the causes of the three and holds it to the same twelve claims at the same bars, on 300 questions nobody has put to
it, and to one more. This file is pushed with the rule, the kernels and the reader before the test questions are opened,
and sealed with them before they are read (`SEAL.json`), so GitHub's clock holds the order. A claim that fails stays here,
in red.

## What round two got wrong, and what was changed

| red in round two | why | what was changed |
|---|---|---|
| C12: the right line given or shown for 158 of 180, 87.8% against a bar of 88% | the deeper reader said no to 41 right lines and a quiet yes to 32. It had been taught on legal files and general reading: never on a policy, a register, a log, a tender or a chat, and seldom on a note of three words | it went back to school on 258 invented organisations and their files, in the shapes files come in, and 15,426 questions about them, each put in full, in other words and as a short note, on top of its old lessons. It took two terms, the second with twice the share of whole legal files, so that it kept its law. One network now reads where there were two, and the readers come to 152 MB where they were 177 MB. How: `experiments/verifier-r5` in the privilege repository. The new reader stands beside the old one, which that product still uses |
| C9: the entropy rule was worth 70 against 73 for the fixed one | it took doubt off as a share of the score, and it stopped one line after its first clear yes, so it seldom read on where another line would have settled it | what a line must reach is now worked out as odds, the same way for both rules: the weights are the ones under which the standing says best how likely the line is to be right, and it is stated when that is better than five to one. The entropy rule stops early only when it is better than twenty to one. The fixed rule stops at its first clear yes, as before, and now also counts how far words and meaning agree, so it is harder to beat |
| C11: with the readers closed, the right line among the three shown for 131 of 180, 72.8% against a bar of 75% | it knew other words for a thing only from a list somebody had written | it also uses links learnt from questions known to be answered by a line: which words of a file stand for which words of a question (`../stands.mjs`, `../links.mjs`) |

One wrong answer of round two quoted a line that was itself a question. A line that only asks is now left out before
anything is read (`../kind.mjs`).

## What had been seen before writing these

980 questions, all of them open: 474 on law files, 56 practice ones, the 150 of round one and the 300 of round two. 581
have an answer. Worth is the right answers less five for each wrong one.

| | right | wrong | worth | the right line given or shown | lines read, against no ladder |
|---|---|---|---|---|---|
| all 980: round two's reader, its own rule | 373 | 12 | 313 | 534 of 581 | 41% |
| all 980: the schooled reader, the fixed rule | 416 | 17 | 331 | 544 of 581 | 39% |
| all 980: the schooled reader, the entropy rule | 424 | 18 | 334 | 544 of 581 | 42% |
| the 450 of rounds one and two: round two's reader | 138 | 6 | 108 | 241 of 270 | 44% |
| the 450: the schooled reader, the fixed rule | 176 | 9 | 131 | 252 of 270 | 40% |
| the 450: the schooled reader, the entropy rule | 184 | 9 | 139 | 252 of 270 | 44% |

The gain is on business files. On the 474 law questions the two come out level: worth 171 with the schooled reader under
the fixed rule, 177 with round two's. With the readers closed, the right line is among the three shown for 512 of the 581,
where round two's box had 493.

The reader is the mean of four, two from the first term and two from the second, and does as well here as the best of them.
The numbers of both rules are in `../ladder.mjs`, and both were set the same way: a wrong answer costs five right ones.
Set on some of the packs and tried on the others, with eight readers in turn, the entropy rule came out ahead of the fixed
one with seven of them, by 12 on average over the 980.

The rules were set and the reader chosen on these questions, so they test neither. The test is this one.

## The test

Six packs of files, each with 30 questions its files answer and 20 they do not: 300 questions, 180 with an answer and 120
without. Two AI authors, each on its own, wrote three packs. They were told the shape of the test and which subjects had
been used before, and nothing of the engine, its lessons, its rule or its results. The files were locked by SHA-256 and
the lock was pushed (`packs/LOCK.json`, commit `8c8aa68`) before the first of the new lessons was written, and they have
not been opened as this is pushed. Their labels are then checked by hand and by a second model that has no part in the
engine, and every correction is listed in `AUDIT.md` before anything is read.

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
- **C13 · The schooling did it.** The same 300 questions are read by round two's reader under round two's rule
  (`before/`). The schooled reader states more right answers, and is worth at least 15 more by the count of C9.

The entropy rule is the estate's reading of GEP, by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck
Service LLC.
