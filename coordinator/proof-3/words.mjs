// words.mjs — the sealed test's result in one sentence, made from run.json and nothing else. The question box shows it in every product, and the store's page shows it too.
export const sentence = ({ inCharge, [inCharge]: f }) => `Tested on ${f.asked} questions about files nobody who built it had seen. It answered ${f.stated} by itself, ${f.right} right and ${f.wrong} wrong, and handed ${f.person} to a person. The files do answer ${f.asked - f.unanswerable} of the questions, and for ${f.right + f.among} of those it gave or showed the right line. Of the ${f.unanswerable} they do not answer, ${f.held} went to a person.`;
/** the file the products carry */
export const file = (r) => `// measured.mjs — the sealed test's result, in the words the box shows. Written by tools/coordinator-proof.mjs --words from proof-3/run.json; --check compares the two.\nexport const MEASURED = ${JSON.stringify(sentence(r))};\n`;
export default { sentence, file };
