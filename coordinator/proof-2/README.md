# Round two of the coordinator's sealed test

300 questions about files nobody who built it had seen. 9 of 12 claims passed, and three are red: C9, C11 and C12.
The [claims](CLAIMS.md), the [audit of the questions](AUDIT.md), the packs and the judge were sealed and pushed
(`d55a4d3`) before anything was read; every reading and the [result](run.json) are here too, and the gate works the
result out again on every push.

**When it speaks, it is right 88 times in 91** (96.7%; round one: 51 in 57). The deeper reader on its own, reading more
than twice as many lines, gets 123 right and 22 wrong. 119 of the 120 questions the files do not answer went to a person.

**The three reds**

- **C9, the entropy rule.** It got 90 right and 4 wrong, worth 70 at five right ones for a wrong one. The fixed rule got
  88 and 3, worth 73. It had to be 5 ahead, so the fixed rule is in charge, in every product.
- **C11, before anything is downloaded.** The right line was among the three shown for 131 of 180 questions, 72.8% against
  a bar of 75%.
- **C12, the right line in front of you.** Given or shown for 158 of 180, 87.8% against a bar of 88%: one question short.
  The audit struck a second line from one label before the run, and that line is the one the coordinator put first there.
  With it the claim would have passed. The strike was public before anything was read, so the red stands.

**Where the right line was lost**, over the 180 questions that have one (`node coordinator/proof-2/lost.mjs`):

| | in their words | in other words | short | all |
|---|---|---|---|---|
| answered right | 50 | 14 | 24 | 88 |
| answered wrong | 0 | 2 | 0 | 2 |
| left out before it was read | 0 | 3 | 1 | 4 |
| never among the lines found | 0 | 6 | 2 | 8 |
| found, but past the fourth | 1 | 4 | 0 | 5 |
| read, and the deeper reader said no | 5 | 27 | 9 | 41 |
| the deeper reader said yes, but not clearly enough | 5 | 7 | 20 | 32 |

So round three belongs to the deeper reader. It says no to a right line, or a yes too quiet to count, for 73 of the 180,
most of them questions put in other words and short ones such as "Trust referee?". One of the three wrong answers quoted a
line that is itself a question, and such a line can never be an answer.

[Round one](../proof/README.md) asked 150 questions: 8 of 11 claims passed.
