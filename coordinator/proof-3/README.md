# Round three of the coordinator's sealed test

300 new questions about files nobody who built it had seen. 12 of 13 claims passed, and one is red: C9. The
[claims](CLAIMS.md), the rule, the kernels and the reader were pushed (`9fdaf25`) before the questions were opened. The
[audit of the questions](AUDIT.md), the packs and the judge were sealed and pushed (`9acb6d3`) before anything was read.
Every reading and the [result](run.json) are here too, and the gate works the result out again on every push.

**When it speaks, it is right 122 times in 125** (97.6%; round two: 88 in 91). The deeper reader on its own, reading two
and a half times as many lines, gets 140 right and 17 wrong. 119 of the 120 questions the files do not answer went to a
person. Where the files do answer, the right line is given, or is the first one shown to a person, for 163 of the 180.

**The schooling did it** (C13). Asked the same 300 questions, round two's reader under its own rule gets 101 right and 4
wrong. The schooled one gets 122 and 3, in a download of 152 MB where it was 177 MB. Read again in a second runtime, all
300 end with the same step and the same line.

**Before anything is downloaded**, the right line is among the three shown for 150 of the 180, 83.3% against a bar of 75%.
Round two missed that bar on its own questions, with 72.8%.

**The red is C9, the entropy rule.** It got 126 right and 6 wrong, worth 96 at five right ones for a wrong one. The fixed
rule got 122 and 3, worth 107, so it stays in charge, in every product. All three of the extra wrong answers are to
questions the files do not answer, and that names the cause. The entropy is taken over the lines read: it says how open it
is which of them is the answer, and "none of them" has no share in it. When none answers, the nearest still stands clear of
the rest, and the doubt reads low where it should read high. The mend is to give "none of them" a share of its own.

**The three wrong answers of the rule in charge**, each shown with its line and its page:

- a rule where its exception applies: a break after four and a half hours, when a school run needs one after four;
- a figure that another file replaces: 45 minutes to reach a trapped passenger, when the answers to the council's
  questions make it 60 out of hours;
- a price that is not the one asked for: a roofer's quote without scaffolding, when the question was with it.

**Where the right line was lost**, over the 180 questions that have one (`node coordinator/proof-3/lost.mjs`):

| | in their words | in other words | short | all | round two |
|---|---|---|---|---|---|
| answered right | 55 | 27 | 40 | 122 | 88 |
| answered wrong | 1 | 1 | 0 | 2 | 2 |
| left out before it was read | 0 | 5 | 0 | 5 | 4 |
| never among the lines found | 1 | 6 | 2 | 9 | 8 |
| found, but past the fourth | 0 | 1 | 0 | 1 | 5 |
| read, and the deeper reader said no | 4 | 13 | 9 | 26 | 41 |
| the deeper reader said yes, but not clearly enough | 4 | 9 | 2 | 15 | 32 |

The deeper reader's no, or a yes too quiet to count, now costs 41 of the 180, where it cost 73. For 37 of those 41 the
right line is still the first one the person sees. What is left to win is in questions put in other words, and in files that
disagree with each other: a rule and its exception, a figure and the one that replaced it.

[Round two](../proof-2/README.md) passed 9 of 12 claims, and [round one](../proof/README.md) 8 of 11, on 150 questions.
