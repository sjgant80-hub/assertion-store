// other.mjs — the same thing in other words. People ask in their own words and files answer in theirs: "who looks over the accounts?" and "access is reviewed by the IT Lead". This view matches the two, first by word
// family (capped, cap; paid, payment), then by a list of everyday words and set phrases that stand for one another at work. It only ever helps a line to be looked at: whether the line answers is for a reader to say.
//   rootOf(word)                 → the head of its family: an irregular form to its base, the ending off, a doubled last letter made one
//   rootsIn(texts)               → the texts, indexed by word family
//   ideasOf(question)            → what the question asks about, one idea to a word or a set phrase: [{ own: [roots], like: Set of the roots that stand for them }]
//   inOtherWords(index, ideas)   → [{ i, score }]: the texts that meet the ideas, best first. A word of the family counts in full, one that stands for it counts LIKE
// The shorter list of legal families in privilege's ground.mjs is taken in with this one. Pure and total: input it cannot read meets nothing.
import { stem, FAMILIES } from './vendor/privilege/src/ground.mjs';
import { terms } from './vendor/privilege/vendor/weave/src/recall.mjs';

export const LIKE = 0.6;
const FULL = 1.2, LONG = 0.75;      // how soon a word said again stops counting, and how much a long line is held back: the usual two numbers of a search by words
// one group to a line, a comma between its words; two or three words may stand for one ("sign off")
export const GROUPS = `
pay, payment, settle, remit, hand over
price, cost, charge, fee, rate, amount, sum, value, worth, money, figure
spend, expense, expenditure, outlay, budget
bill, invoice, statement
salary, wage, pay, remuneration, earnings, payroll
refund, reimburse, repay, pay back, money back, credit
discount, reduction, rebate, money off, knock off, deduct, take off, taken off, deduction
fine, penalty, deduction, forfeit
compensation, damages, redress, payout, make up for
deposit, bond, security, retention
debt, arrears, owe, owed, outstanding, unpaid, overdue, shortfall, balance
turnover, revenue, sales, income, takings
profit, surplus, margin
cap, limit, maximum, ceiling, most, no more than, exceed, up to, upper, on the hook
minimum, least, at least, lowest, fewest
increase, rise, raise, uplift, grow, go up, went up, higher
reduce, decrease, lower, cut, drop, fall, go down
start, begin, commence, launch, kick off, first
end, finish, stop, cease, expire, expiry, terminate, close, run out, runs out, lapse, conclude, complete, completion, come to an end
cancel, terminate, withdraw, call off, pull out, rescind, walk away, get out of
extend, renew, renewal, prolong, roll over, carry on, continue, extension
delay, late, postpone, put off, hold up, slip, behind, overdue
suspend, hold, pause, on hold, put on hold, stop
quick, fast, rapid, soon, prompt, swift, urgent, immediately, within
report, notify, tell, inform, let know, alert, own up, raise, disclose, flag, advise
notice, warning, notification, notify
reply, respond, answer, response, get back, acknowledge
ask, request, apply, seek, application
approve, approval, authorise, sign off, signs off, signed off, agree, permission, consent, permit, say yes, accept, grant, go ahead
refuse, reject, decline, turn down, say no, deny, object
forbid, ban, prohibit, not allowed, disallow, prevent, must not
allow, let, permit, able, entitled
check, inspect, examine, review, audit, look over, looks over, looked over, look at, verify, test, assess, go over, monitor, inspection, examination
decide, determine, choose, select, pick, decision
responsible, in charge, duty, look after, looks after, accountable, owner, handle, manage
manager, boss, head, lead, director, supervisor, chief, officer
person, somebody, someone, people, individual, anyone
staff, employee, worker, operative, colleague, team, personnel, workforce, crew
recruit, hire, appoint, take on, takes on, taken on, employ, vacancy, recruitment, appointment
dismiss, sack, let go, redundant, redundancy, lay off, dismissal
resign, quit, leave, departure, leaver, resignation
holiday, leave, time off, vacation, absence, away
sick, ill, illness, sickness, unwell, absence
train, training, course, teach, instruct, induction, refresher
qualified, certificate, qualification, certified, accredited, accreditation, licence
experience, track record, background, history
supplier, vendor, provider, contractor, subcontractor, firm, company, business, agency
customer, client, buyer, purchaser
tenant, occupier, lessee, renter, leaseholder
landlord, lessor, freeholder, owner
guarantor, backer, surety, guarantee
lease, tenancy, letting, rent
premises, building, property, unit, site, place
repair, fix, mend, maintain, maintenance, upkeep, put right, remedy, make good, patch up, patch, patching
replace, swap, substitute, exchange, replacement
damage, fault, defect, break, broken, failure, fail, go wrong, went wrong
mistake, error, wrong, incorrect, slip
accident, incident, injury, hurt, injure, harm
first aid, first aider, hurt, injury, medical
fire, burn, blaze, burn down, burns down
evacuate, evacuation, everyone out, get out, drill
flood, leak, water, burst, ingress
outage, power cut, electricity, power, battery, downtime
backup, back up, copy, restore, recover, recovery
password, passphrase, credential, login, log in, sign in, access, account, authentication
key, fob, door, entry, entrance, access, gate, lock
visitor, guest, caller
laptop, device, computer, machine, gadget, equipment, hardware, kit
software, system, application, app, program, platform, tool
data, information, record, detail
breach, compromise, hack, attack, leak
delete, erase, destroy, wipe, get rid, dispose, shred, disposal, throw away, destruction, deletion
store, keep, hold, retain, retention, archive, save, storage
transfer, move, hand over, pass, relocate, switch
deliver, delivery, send, dispatch, ship, drop off, shipment, despatch
collect, collection, pick up, fetch
order, buy, purchase, procure, acquire, procurement
sell, sale, dispose
stock, inventory, supplies, consumable, goods, material
complaint, grievance, unhappy, dissatisfied, complain
dispute, disagreement, argument, row, claim, quarrel, conflict, contest, contested
court, tribunal, judge, proceedings, legal action, sue, litigation, issue
mediate, mediation, mediator, go-between, go between, arbitrate, arbitration, adjudication, neutral
lawyer, solicitor, barrister, counsel, legal
expert, specialist, surveyor, engineer, consultant, adviser, professional
contract, agreement, deal, arrangement, deed
change, variation, amend, alter, alteration, vary, update, modify, revise, amendment, revision
clause, term, condition, provision, rule
must, have to, required, obliged, need, mandatory, compulsory, requirement
insurance, cover, insurer, policy, insured, indemnity, underwriter
risk, hazard, danger, threat, dangerous
protect, protection, safe, safety, secure, protective
uniform, clothing, wear, workwear, clothes
noise, noisy, loud, sound
clean, wash, hygiene, disinfect, sterilise, cleaning
waste, rubbish, refuse, litter, recycling, trash
vehicle, van, car, lorry, fleet, truck
travel, journey, trip, transport, mileage
meeting, get together, appointment, meet
visit, attend, come, attendance
telephone, phone, call, ring
email, message, write, letter, post, mail
document, paper, paperwork, form, file
sign, signature, execute, countersign
witness, statement, testimony, evidence, proof, prove
will, testament, estate, probate
legacy, bequest, inherit, gift, leave, left, inheritance, bequeath
executor, trustee, administrator, personal representative
beneficiary, heir
die, death, dead, deceased, pass away, passed away, late
funeral, burial, cremation, bury
child, children, son, daughter, kid, minor
husband, wife, spouse, partner, married, marriage
parent, mother, father, mum, dad
brother, sister, sibling, nephew, niece, cousin, uncle, aunt, relative, family
house, home, flat, dwelling, residence, address, live, property
mortgage, loan, borrow, lend, finance
pension, retirement, retire
share, percentage, proportion, part, split, portion, slice, fraction
total, altogether, overall, whole, entire, in all
average, typical, usual, normal, standard
estimate, quote, quotation, forecast, expect, projected
target, goal, aim, objective
measure, indicator, metric, score, performance, result, rating
plan, programme, schedule, timetable, rota, calendar
stage, phase, milestone, step
deadline, due, latest, closing date, last date, cut-off
annual, yearly, every year, each year, per year, a year, twelve months
quarterly, every three months, quarter, three months
monthly, every month, each month, a month
weekly, every week, each week, a week
daily, every day, each day, a day
six months, twice a year, half-yearly, six-monthly
night, overnight, evening, out of hours, after hours
reason, why, because, cause, explain, explanation, ground
purpose, aim, intend, intention
need, want, require, necessary
use, operate, operation, run, switch on, turn on
turn off, switch off, shut down, isolate, close
find, discover, detect, identify, spot, come across, found
lose, lost, missing, mislay, misplace, mislaid, loss
steal, theft, stolen, thief, burglary
confidential, secret, private, privacy, sensitive
warranty, guarantee, promise, undertake, undertaking, commit, commitment
install, fit, put in, set up, installation, fitting
remove, take away, strip out, clear, removal
engineer, technician, mechanic
doctor, nurse, medical, clinic, hospital
school, pupil, student, teacher, education
apprentice, trainee, junior
temporary, temp, casual, interim, agency
shift, overtime, extra hours, hours, working hours
probation, trial
handover, exit, transition, hand over
case study, testimonial, example
carbon, emission, environment, environmental, energy, green
volunteer, community, charity, social value
win, award, successful, chosen, selected
bid, tender, offer, proposal, submission, propose
council, authority, public body
regulator, regulation, law, statute, act, legislation
register, list, log
chair, chairman, chairperson
company, firm, business, organisation, corporation
insolvent, bankrupt, liquidation, administration, go bust
publish, public, announce, press
called, name, known as, title
number, how many, count, quantity
reference, ref, code
latest, newest, most recent, last, current
previous, former, old, earlier, before, prior, past
next, following, upcoming, future, after
again, repeat, redo, remake, rework, second time
free, no charge, without charge, for nothing, gratis, at no cost, free of charge, waive
extra, additional, further, more, another
only, sole, exclusive, just
except, exception, exempt, excluded, apart from, unless, exclude, exemption, excluding
include, contain, comprise, consist
half, halves, equal, equally, split
alone, on their own, single, sole, by themselves
twice, double, second, two
important, key, critical, priority, essential, main, serious, major, severe
small, minor, little, slight, low
large, big, high, great
help, assist, support, helpdesk, assistance
wait, lead time, turnaround, queue, waiting time
submit, file, lodge, serve, provide, hand in
absent, miss, missed, no-show
speak, talk, discuss, discussion, conversation, say
liable, liability, blame, fault, responsible
spare, reserve, standby, contingency, fallback
remote, home working, work from home, from home, homeworking
encrypt, encryption, scramble, cipher
subprocessor, sub-processor, third party, processor
website, web, online, internet, site
photo, photograph, picture, image
map, drawing, plan, diagram
food, meal, lunch, catering, canteen
furniture, belongings, possessions, contents, chattels, personal effects
jewellery, ring, necklace, watch, brooch
savings, investments, shares, stocks, bonds, investment
bank, building society, account
tax, duty, levy, hmrc
value, valuation, valued, worth, appraisal
`.trim().split('\n').map((l) => l.split(',').map((w) => w.trim()));
const IRREG = Object.fromEntries('bought buy|sold sell|left leave|told tell|found find|spent spend|lost lose|met meet|broke break|broken break|chose choose|chosen choose|done do|grew grow|grown grow|knew know|known know|led lead|lent lend|ran run|rose rise|risen rise|said say|saw see|seen see|shown show|spoke speak|spoken speak|stood stand|stole steal|stolen steal|taught teach|thought think|threw throw|thrown throw|went go|gone go|won win|wore wear|worn wear|people person|built build|brought bring|came come|dealt deal|drawn draw|drew draw|drove drive|driven drive|fell fall|fallen fall|felt feel|flew fly|forbidden forbid|forgot forget|forgotten forget|got get|hid hide|hidden hide|laid lay|meant mean|rang ring|sought seek|slept sleep|sprung spring|stuck stick|swore swear|sworn swear|woke wake|wound wind|withdrew withdraw|withdrawn withdraw|dying die|died die|dies die|dead die|death die|lives live|wives wife|halves half|losses lose|loss lose|proof prove|sale sell|choice choose|growth grow|weight weigh|speech speak|injury injure|injuries injure|agreed agree|supply supplier|supplied supplier'.split('|').map((x) => x.split(' ')));
const words = (t) => (typeof t === 'string' ? t.toLowerCase().match(/[a-z0-9]+/g) : null) || [];

const known = new Map();            // a word's root is worked out once, however many lines it stands in
export function rootOf(word) {
  const w = String(word).toLowerCase(); let s = known.get(w);
  if (s === undefined) {
    s = stem(Object.hasOwn(IRREG, w) ? IRREG[w] : w); if (Object.hasOwn(IRREG, s)) s = stem(IRREG[s]);
    if (s.length > 3 && /([^lsz])\1$/.test(s)) s = s.slice(0, -1);
    if (s.length > 3 && /[iy]$/.test(s)) s = s.slice(0, -1);
    known.set(w, s);
  }
  return s;
}

// what each word, and each set phrase, may be said as: the roots of the single words in its groups
const STANDS = new Map();
for (const g of [...GROUPS, ...FAMILIES]) { const roots = g.filter((w) => words(w).length === 1).map(rootOf); for (const w of g) { const k = words(w).map(rootOf).join(' '); STANDS.set(k, new Set([...(STANDS.get(k) || []), ...roots])); } }
const LONGEST = Math.max(...[...STANDS.keys()].map((k) => k.split(' ').length));

export function rootsIn(texts) {
  const at = new Map(), long = []; let total = 0;
  (Array.isArray(texts) ? texts : []).forEach((t, i) => {
    const rs = terms(typeof t === 'string' ? t : '').map(rootOf), said = new Map(); long.push(rs.length); total += rs.length;
    for (const r of rs) said.set(r, (said.get(r) || 0) + 1);
    for (const [r, c] of said) { if (!at.has(r)) at.set(r, []); at.get(r).push([i, c]); }
  });
  return { n: long.length, at, long, usual: total / (long.length || 1) };
}

export function ideasOf(question) {
  const rs = words(question).map(rootOf), keep = new Set(terms(typeof question === 'string' ? question : '').map(rootOf)), out = [], used = new Set(), had = new Set();
  // a set phrase is one idea, the longest first; then every word that is left and is worth looking for
  for (let n = LONGEST; n > 1; n--) for (let i = 0; i + n <= rs.length; i++) { const some = rs.slice(i, i + n), k = some.join(' '); if (STANDS.has(k) && !some.some((_, j) => used.has(i + j))) { some.forEach((_, j) => used.add(i + j)); out.push({ own: some.filter((r) => keep.has(r)), like: STANDS.get(k) }); } }
  rs.forEach((r, i) => { if (used.has(i) || !keep.has(r) || had.has(r)) return; had.add(r); out.push({ own: [r], like: STANDS.get(r) || new Set() }); });
  return out;
}

export function inOtherWords(index, ideas) {
  const score = new Map();
  for (const { own, like } of ideas) {
    const best = new Map(), put = (r, weight) => { for (const [i, c] of index.at.get(r) || []) best.set(i, Math.max(best.get(i) || 0, (weight * c) / (c + FULL * (1 - LONG + (LONG * index.long[i]) / index.usual)))); };
    for (const r of like) put(r, LIKE); for (const r of own) put(r, 1);
    const rare = Math.log(1 + (index.n - best.size + 0.5) / (best.size + 0.5)); for (const [i, v] of best) score.set(i, (score.get(i) || 0) + rare * v);     // an idea half the lines meet says little of any one of them
  }
  return [...score].map(([i, s]) => ({ i, score: s })).sort((a, b) => b.score - a.score || a.i - b.i);
}
export default { LIKE, GROUPS, rootOf, rootsIn, ideasOf, inOtherWords };
