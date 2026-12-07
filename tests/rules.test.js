// Run with: node tests/rules.test.js
// Every expected value below is worked out by hand from the rule text.
"use strict";
var C = require("../rules.js");
var U = C._util;
var pass = 0, fail = 0;
function rule(id) { return C.RULES.filter(function (r) { return r.id === id; })[0]; }
function eq(name, got, want) {
  var ok = Math.abs(got - want) < 0.01;
  if (ok) pass++; else { fail++; console.log("FAIL " + name + ": got " + got + ", want " + want); }
}
function is(name, cond) { if (cond) pass++; else { fail++; console.log("FAIL " + name); } }

// --- date helpers
eq("diffDays", U.diffDays(U.D("2026-12-01"), U.D("2026-12-06")), 5);
// 2026-12-12 is the 2nd Saturday, 2026-12-13 Sunday. 7 bank working days from Wed 2026-12-09:
// 10 Th,11 F,(12 Sat2 off),(13 Sun off),14 M,15 Tu,16 W,17 Th,18 F -> 7th = 18 Dec
is("bank working days", U.iso(U.addWorkingDays(U.D("2026-12-09"), 7, "bank", {})) === "2026-12-18");
// 1st Saturday counts as a bank working day: from Thu 2026-12-03 -> 4 F, 5 Sat(1st, working) ...
is("1st Saturday works", U.iso(U.addWorkingDays(U.D("2026-12-03"), 2, "bank", {})) === "2026-12-05");
// market: 3 working days from Fri 2026-12-04 -> Mon 7, Tue 8, Wed 9
is("market working days", U.iso(U.addWorkingDays(U.D("2026-12-04"), 3, "market", {})) === "2026-12-09");
is("holiday skipped", U.iso(U.addWorkingDays(U.D("2026-12-04"), 3, "market", U.parseHolidays("2026-12-08"))) === "2026-12-10");
is("inr format", U.inr(1234567) === "₹12,34,567");

// --- failed payment: ATM T+5, reversed on day 12 -> late 7 days -> ₹700
var r = rule("failed-payment").compute({ ptype: "atm", txn: "2026-11-01", fixed: "2026-11-13" });
eq("ATM late days", r.lateDays, 7); eq("ATM amount", r.amount, 700);
r = rule("failed-payment").compute({ ptype: "upi_p2p", txn: "2026-11-01", fixed: "2026-11-02" });
eq("UPI on time", r.amount, 0);
r = rule("failed-payment").compute({ ptype: "upi_p2p", txn: "2026-11-01", fixed: "2026-11-05" });
eq("UPI 3 days late", r.amount, 300);

// --- property documents: repaid 1 Jan 2026, due 31 Jan, released 10 Feb -> 10 days -> ₹50,000
r = rule("property-documents").compute({ repaid: "2026-01-01", released: "2026-02-10" });
eq("docs amount", r.amount, 50000);
r = rule("property-documents").compute({ repaid: "2026-01-01", released: "2026-03-12", lost: true });
eq("docs lost (60 days)", r.amount, 50000);
is("docs pre-Dec-2023 rejected", !!rule("property-documents").compute({ repaid: "2023-10-01", released: "2023-12-20" }).error);

// --- card closure: request Wed 9 Dec 2026 -> due 18 Dec; closed 28 Dec -> 10 days -> ₹5,000
r = rule("card-closure").compute({ req: "2026-12-09", closed: "2026-12-28" });
eq("card closure", r.amount, 5000);

// --- credit report: filed 1 Oct, due 31 Oct, resolved 15 Nov -> 15 days -> ₹1,500
r = rule("credit-report").compute({ filed: "2026-10-01", resolved: "2026-11-15" });
eq("credit report", r.amount, 1500);

// --- insurance (health 30-day): intimation 1 Jun, last doc 10 Jun, due 10 Jul, paid 30 Jul
// interest from 1 Jun to 30 Jul = 59 days at 8.25% on 2,00,000 = 2,667.12
r = rule("insurance-claim").compute({ kind: "health", amount: "200000", intimation: "2026-06-01", clock: "2026-06-10", paid: "2026-07-30", rate: "6.25" });
eq("health interest", r.amount, 200000 * 0.0825 * 59 / 365);
r = rule("insurance-claim").compute({ kind: "health", amount: "200000", intimation: "2026-06-01", clock: "2026-06-10", paid: "2026-07-05", rate: "6.25" });
eq("health on time", r.amount, 0);
// 15-day clock makes the same payment late: due 25 Jun, paid 5 Jul -> 34 days interest
r = rule("insurance-claim").compute({ kind: "health", short: true, amount: "200000", intimation: "2026-06-01", clock: "2026-06-10", paid: "2026-07-05", rate: "6.25" });
eq("health 15-day", r.amount, 200000 * 0.0825 * 34 / 365);
// life, no investigation: due 16 Jun, paid 20 Jun -> 19 days
r = rule("insurance-claim").compute({ kind: "life", amount: "1000000", intimation: "2026-06-01", paid: "2026-06-20", rate: "6.25" });
eq("life interest", r.amount, 1000000 * 0.0825 * 19 / 365);

// --- MF redemption: Fri 4 Dec 2026 -> due Wed 9 Dec; paid Mon 14 Dec -> 5 days at 15% on 1,00,000
r = rule("mf-redemption").compute({ kind: "red", start: "2026-12-04", amount: "100000", paid: "2026-12-14" });
eq("MF interest", r.amount, 100000 * 0.15 * 5 / 365);

// --- IPO: close Mon 7 Dec 2026, due Wed 9 Dec, unblocked Mon 14 Dec -> 5 days
// small amount: 15% of 15,000 /365 = 6.16/day < 100 -> ₹500
r = rule("ipo-unblock").compute({ close: "2026-12-07", amount: "15000", unblocked: "2026-12-14" });
eq("IPO floor", r.amount, 500);
// large amount: 15% of 5,00,000 /365 = 205.48/day -> 1,027.40
r = rule("ipo-unblock").compute({ close: "2026-12-07", amount: "500000", unblocked: "2026-12-14" });
eq("IPO 15%", r.amount, 500000 * 0.15 / 365 * 5);

// --- flight
var f = rule("flight");
eq("cancel short flight capped", f.compute({ scen: "cancel", fare: "8000", block: "1" }).amount, 5000);
eq("cancel cheap fare", f.compute({ scen: "cancel", fare: "3500", block: "3" }).amount, 3500);
eq("cancel medium", f.compute({ scen: "cancel", fare: "9000", block: "2" }).amount, 7500);
eq("cancel force majeure", f.compute({ scen: "cancel", fare: "9000", block: "2", fm: true }).amount, 0);
eq("denied 1h", f.compute({ scen: "denied", fare: "6000", alt: "1h" }).amount, 0);
eq("denied 24h", f.compute({ scen: "denied", fare: "4000", alt: "24h" }).amount, 8000);
eq("denied 24h cap", f.compute({ scen: "denied", fare: "6000", alt: "24h" }).amount, 10000);
eq("denied >24h", f.compute({ scen: "denied", fare: "4000", alt: "more" }).amount, 16000);
eq("denied >24h cap", f.compute({ scen: "denied", fare: "6000", alt: "none" }).amount, 20000);
eq("downgrade domestic", f.compute({ scen: "down", fare: "10000", sector: "dom" }).amount, 7500);
eq("downgrade long-haul short", f.compute({ scen: "down", fare: "10000", sector: "i1500" }).amount, 3000);
eq("delay no cash", f.compute({ scen: "delay", fare: "10000" }).amount, 0);

// --- RERA: 50,00,000 paid, promised 1 Jan 2026, possession 1 Jan 2027 (365 days) at 11% -> 5,50,000
r = rule("rera-possession").compute({ paid: "5000000", promised: "2026-01-01", got: "2027-01-01", state: "MH", mclr: "9" });
eq("RERA", r.amount, 550000);

// --- MSME: 1,00,000, accepted 1 Jan 2026, no agreement -> due 16 Jan; paid 16 Feb (31 days)
// rate 3 x 6.25 = 18.75% monthly compounding over 31/(365/12) months
r = rule("msme-payment").compute({ amount: "100000", accepted: "2026-01-01", paid: "2026-02-16", rate: "6.25" });
eq("MSME interest", r.amount, 100000 * (Math.pow(1 + 0.1875 / 12, 31 / (365 / 12)) - 1));
r = rule("msme-payment").compute({ amount: "100000", accepted: "2026-01-01", terms: "90", paid: "2026-02-15", rate: "6.25" });
is("MSME cap 45 days", U.iso(r.due) === "2026-02-15" && r.amount === 0);

// --- telecom
eq("postpaid rebate", rule("telecom-outage").compute({ plan: "post", days: "3", rent: "600", cycle: "30" }).amount, 60);
eq("prepaid days", rule("telecom-outage").compute({ plan: "pre", days: "2" }).unitDays, 2);

// --- deceased claims: docs 1 Nov, due 16 Nov, paid 26 Nov (10 days) at 10.25% on 5,00,000
r = rule("deceased-claim").compute({ kind: "dep", docs: "2026-11-01", done: "2026-11-26", amount: "500000", rate: "6.25" });
eq("deceased deposit", r.amount, 500000 * 0.1025 * 10 / 365);
eq("deceased locker", rule("deceased-claim").compute({ kind: "locker", docs: "2026-11-01", done: "2026-11-21" }).amount, 25000);

// --- income tax: FY 2025-26, on time, from 1 Apr 2026 to 15 Aug 2026 = 5 months, 0.5% x 5 on 40,000 = 1,000
eq("months or part", U.monthsOrPart(U.D("2026-04-01"), U.D("2026-08-15")), 5);
eq("months exact", U.monthsOrPart(U.D("2026-04-01"), U.D("2026-07-01")), 3);
eq("IT refund", rule("income-tax-refund").compute({ fy: "2025", refund: "40000", got: "2026-08-15" }).amount, 1000);
eq("IT refund short", rule("income-tax-refund").compute({ fy: "2025", refund: "40000", got: "2026-08-15", paid_int: "800" }).amount, 200);
// late filer: filed 10 Oct 2026, refund 5 Dec 2026 -> 2 months (10 Oct-10 Dec covers it) -> 400
eq("IT late filer", rule("income-tax-refund").compute({ fy: "2025", refund: "40000", late: true, filed: "2026-10-10", got: "2026-12-05" }).amount, 400);

// --- GST: applied 1 Jan, due 2 Mar, got 1 Apr (30 days) at 6% on 10,00,000
eq("GST 6%", rule("gst-refund").compute({ amount: "1000000", applied: "2026-01-01", got: "2026-04-01" }).amount, 1000000 * 0.06 * 30 / 365);
eq("GST 9%", rule("gst-refund").compute({ amount: "1000000", applied: "2026-01-01", got: "2026-04-01", appeal: true }).amount, 1000000 * 0.09 * 30 / 365);

// --- EPF: filed 1 Oct, due 21 Oct, got 31 Oct (10 days) at 12% on 3,00,000
eq("EPF", rule("epf-claim").compute({ amount: "300000", filed: "2026-10-01", got: "2026-10-31" }).amount, 300000 * 0.12 * 10 / 365);

// --- Telangana power
var pw = rule("electricity");
eq("fuse urban late", pw.compute({ ev: "fuse", area: "u", hours: "6" }).amount, 200);
eq("fuse rural ok", pw.compute({ ev: "fuse", area: "r", hours: "6" }).amount, 0);
eq("transformer many", pw.compute({ ev: "dt", area: "u", hours: "30", many: true }).amount, 200);
is("TG new connection not in table", pw.compute({ ev: "conn", area: "u", from: "2026-10-01", to: "2026-11-10" }).info === true);
eq("meter rural", pw.compute({ ev: "meter", area: "r", from: "2026-10-01", to: "2026-10-20" }).amount, 800);

// --- v2: unauthorised transactions (2017 rules until 31 Dec 2026)
var ut = rule("unauthorised-txn");
eq("UT third 2d", ut.compute({ when: "2026-11-01", cause: "third", amount: "40000", days: "2", acct: "sav" }).amount, 40000);
eq("UT third 5d savings", ut.compute({ when: "2026-11-01", cause: "third", amount: "40000", days: "5", acct: "sav" }).amount, 30000);
eq("UT third 5d bsbd small", ut.compute({ when: "2026-11-01", cause: "third", amount: "3000", days: "5", acct: "bsbd" }).amount, 0);
eq("UT third 9d", ut.compute({ when: "2026-11-01", cause: "third", amount: "40000", days: "9", acct: "sav" }).amount, 0);
eq("UT bank fault", ut.compute({ when: "2026-11-01", cause: "bank", amount: "40000" }).amount, 40000);
// 2027 rules
eq("UT 2027 third 5d", ut.compute({ when: "2027-02-01", cause: "third", amount: "40000", days: "5" }).amount, 40000);
eq("UT 2027 self 20k", ut.compute({ when: "2027-02-01", cause: "self", amount: "20000", days: "2" }).amount, 17000);
eq("UT 2027 self 40k cap", ut.compute({ when: "2027-02-01", cause: "self", amount: "40000", days: "2" }).amount, 25000);
eq("UT 2027 self 60k", ut.compute({ when: "2027-02-01", cause: "self", amount: "60000", days: "2" }).amount, 0);
eq("UT 2026 self", ut.compute({ when: "2026-11-01", cause: "self", amount: "20000", days: "2" }).amount, 0);
// --- locker, gratuity, pension, dividend, baggage
eq("locker cap", rule("locker-loss").compute({ rent: "3000" }).amount, 300000);
eq("locker loss below cap", rule("locker-loss").compute({ rent: "3000", loss: "120000" }).amount, 120000);
// gratuity 5,00,000 payable 1 Jan 2026, paid 11 Apr 2026 (100 days) -> 10% x 100/365
eq("gratuity", rule("gratuity").compute({ amount: "500000", payable: "2026-01-01", paid: "2026-04-11" }).amount, 500000 * 0.10 * 100 / 365);
eq("gratuity on time", rule("gratuity").compute({ amount: "500000", payable: "2026-01-01", paid: "2026-01-25" }).amount, 0);
eq("pension", rule("pension-delay").compute({ amount: "60000", due: "2026-10-01", paid: "2026-10-31" }).amount, 60000 * 0.08 * 30 / 365);
// dividend declared 1 Aug, due 31 Aug, paid 30 Sep (30 days) at 18%
eq("dividend", rule("dividend").compute({ amount: "10000", declared: "2026-08-01", paid: "2026-09-30" }).amount, 10000 * 0.18 * 30 / 365);
eq("baggage domestic cap", rule("baggage").compute({ route: "dom", loss: "45000" }).amount, 20000);
eq("baggage domestic small", rule("baggage").compute({ route: "dom", loss: "8000" }).amount, 8000);
eq("baggage intl", rule("baggage").compute({ route: "intl", loss: "500000", sdr: "115" }).amount, 1519 * 115);
// --- insurance maturity: due 1 Jun, paid 1 Jul (30 days) at 8.25%
eq("maturity", rule("insurance-claim").compute({ kind: "maturity", amount: "1000000", clock: "2026-06-01", paid: "2026-07-01", rate: "6.25" }).amount, 1000000 * 0.0825 * 30 / 365);
is("cashless info", rule("insurance-claim").compute({ kind: "cashless" }).info === true);
// --- RERA states
eq("RERA UP", rule("rera-possession").compute({ paid: "5000000", promised: "2026-01-01", got: "2027-01-01", state: "UP", mclr: "9" }).amount, 500000);
eq("RERA other", rule("rera-possession").compute({ paid: "5000000", promised: "2026-01-01", got: "2027-01-01", state: "XX", rate: "12" }).amount, 600000);
// --- electricity by state
eq("AP fuse rural late", pw.compute({ state: "AP", ev: "fuse", area: "r", hours: "14" }).amount, 100);
eq("MH fuse urban 6h", pw.compute({ state: "MH", ev: "fuse", area: "u", hours: "6" }).amount, 150);
eq("MH fuse cap", pw.compute({ state: "MH", ev: "fuse", area: "u", hours: "30" }).amount, 500);
eq("MH connection 10 days late", pw.compute({ state: "MH", ev: "conn", area: "u", from: "2026-10-01", to: "2026-10-18" }).amount, 100);
is("AP no conn row", pw.compute({ state: "AP", ev: "conn", area: "u", from: "2026-10-01" }).info === true);
// --- escalation helpers
is("escalation date RBI 30d", U.iso(C.escalationDate(rule("credit-report"), "2026-11-01")) === "2026-12-01");
is("escalation date SEBI 21d", U.iso(C.escalationDate(rule("mf-redemption"), "2026-11-01")) === "2026-11-22");
is("escalation letter", C.buildEscalation(rule("credit-report"), rule("credit-report").compute({ filed: "2026-10-01", resolved: "2026-11-15" }), "2026-11-20").indexOf("RBI Ombudsman") > 0);
is("ics", C.buildICS(rule("credit-report"), "2026-11-01").indexOf("DTSTART;VALUE=DATE:20261201") > 0);

// --- v3
eq("NEFT 1L 3 days repo 6", rule("neft-delay").compute({ amount: "100000", days: "3", repo: "6" }).amount, 100000 * 0.08 * 3 / 365);
eq("road known death", rule("road-accident").compute({ kind: "known", harm: "death" }).amount, 500000);
eq("road known hurt", rule("road-accident").compute({ kind: "known", harm: "hurt" }).amount, 250000);
eq("road hit death", rule("road-accident").compute({ kind: "hit", harm: "death" }).amount, 200000);
eq("road hit hurt", rule("road-accident").compute({ kind: "hit", harm: "hurt" }).amount, 50000);
eq("rail death", rule("rail-accident").compute({ harm: "death" }).amount, 800000);
is("rail other info", rule("rail-accident").compute({ harm: "other" }).info === true);
eq("work death age 30", rule("work-injury").compute({ harm: "death", wages: "15000", age: "30" }).amount, 0.5 * 15000 * 207.98);
eq("work total age 16", rule("work-injury").compute({ harm: "total", wages: "10000", age: "15" }).amount, 0.6 * 10000 * 228.54);
eq("work total age 70", rule("work-injury").compute({ harm: "total", wages: "10000", age: "70" }).amount, 0.6 * 10000 * 99.37);
eq("work partial 40%", rule("work-injury").compute({ harm: "partial", wages: "10000", age: "40", pct: "40" }).amount, 0.6 * 10000 * 184.17 * 0.4);
eq("gratuity 10y7m", rule("gratuity-amount").compute({ kind: "reg", wages: "52000", years: "10", months: "7" }).amount, 52000 * 15 / 26 * 11);
eq("gratuity 10y6m", rule("gratuity-amount").compute({ kind: "reg", wages: "52000", years: "10", months: "6" }).amount, 52000 * 15 / 26 * 10);
eq("gratuity under 5y", rule("gratuity-amount").compute({ kind: "reg", wages: "52000", years: "4", months: "2" }).amount, 0);
eq("gratuity fixed term 2y", rule("gratuity-amount").compute({ kind: "fte", wages: "26000", years: "2", months: "0" }).amount, 30000);
eq("gratuity cap", rule("gratuity-amount").compute({ kind: "reg", wages: "400000", years: "30", months: "0" }).amount, 2000000);
var fr = rule("fee-refund");
eq("fee full", fr.compute({ fee: "80000", withdrew: "2026-09-30" }).amount, 80000);
eq("fee october", fr.compute({ fee: "80000", withdrew: "2026-10-15" }).amount, 79000);
is("fee november needs date", fr.compute({ fee: "80000", withdrew: "2026-11-10" }).info === true);
eq("fee 100 slab", fr.compute({ fee: "80000", withdrew: "2026-11-10", late: true, last: "2026-11-30" }).amount, 76000);
eq("fee 100 slab cap", fr.compute({ fee: "300000", withdrew: "2026-11-10", late: true, last: "2026-11-30" }).amount, 295000);
eq("fee 90 slab", fr.compute({ fee: "80000", withdrew: "2026-11-20", late: true, last: "2026-11-30" }).amount, 72000);
eq("fee 80 slab", fr.compute({ fee: "80000", withdrew: "2026-12-10", late: true, last: "2026-11-30" }).amount, 64000);
eq("fee 50 slab", fr.compute({ fee: "80000", withdrew: "2026-12-20", late: true, last: "2026-11-30" }).amount, 40000);
eq("fee nil slab", fr.compute({ fee: "80000", withdrew: "2027-01-15", late: true, last: "2026-11-30" }).amount, 0);
is("forum district nil", C.consumerForum(400000).fee === 0 && /^District/.test(C.consumerForum(400000).forum));
is("forum district 1000", C.consumerForum(5000000).fee === 1000 && /^District/.test(C.consumerForum(5000000).forum));
is("forum state 2000", C.consumerForum(7500000).fee === 2000 && /^State/.test(C.consumerForum(7500000).forum));
is("forum national 3000", C.consumerForum(30000000).fee === 3000 && /^National/.test(C.consumerForum(30000000).forum));
is("consumer complaint", C.buildConsumerComplaint(rule("credit-report"), rule("credit-report").compute({ filed: "2026-10-01", resolved: "2026-11-15" }), 100000).indexOf("DISTRICT CONSUMER") > 0);
is("consumer flag", C.isConsumer(rule("flight")) && !C.isConsumer(rule("gst-refund")));
is("rule count", C.RULES.length === 37);
// --- v3.2
eq("DL fuse 1h late", pw.compute({ state: "DL", ev: "fuse", area: "u", hours: "4" }).amount, 50);
eq("DL fuse 5h late", pw.compute({ state: "DL", ev: "fuse", area: "u", hours: "8" }).amount, 100 + 300);
eq("KL fuse rural late", pw.compute({ state: "KL", ev: "fuse", area: "r", hours: "7" }).amount, 100);
eq("KL fuse on time", pw.compute({ state: "KL", ev: "fuse", area: "u", hours: "3" }).amount, 0);
eq("train late full", rule("train-late").compute({ fare: "2400", late: "4", kind: "e", intime: true, none: true }).amount, 2400);
eq("train late 3h", rule("train-late").compute({ fare: "2400", late: "3", intime: true, none: true }).amount, 0);
eq("train late no TDR", rule("train-late").compute({ fare: "2400", late: "5", intime: false, none: true }).amount, 0);
eq("cheque local", rule("cheque-delay").compute({ kind: "local", amount: "100000", days: "10", rate: "3" }).amount, 100000 * 0.03 * 10 / 365);
eq("cheque abnormal", rule("cheque-delay").compute({ kind: "out", amount: "100000", days: "30", rate: "6.5", abn: true }).amount, 100000 * 0.085 * 30 / 365);
// --- v3.1
eq("DICGC cap", rule("deposit-insurance").compute({ bal: "800000" }).amount, 500000);
eq("DICGC set-off", rule("deposit-insurance").compute({ bal: "300000", owe: "50000" }).amount, 250000);
is("DICGC due", U.iso(rule("deposit-insurance").compute({ bal: "100000", aid: "2026-01-01" }).due) === "2026-04-01");
// crop: cutoff 1 Jun, penalty from 11 Jun, paid 11 Jul = 30 days
eq("crop 12%", rule("crop-insurance").compute({ amount: "50000", cutoff: "2026-06-01", paid: "2026-07-11" }).amount, 50000 * 0.12 * 30 / 365);
eq("crop on time", rule("crop-insurance").compute({ amount: "50000", cutoff: "2026-06-01", paid: "2026-06-08" }).amount, 0);
// cane: delivered 1 Jan, due 15 Jan, paid 14 Feb = 30 days
eq("cane 15%", rule("cane-dues").compute({ amount: "200000", delivered: "2026-01-01", paid: "2026-02-14" }).amount, 200000 * 0.15 * 30 / 365);
eq("retrench 5y7m", rule("retrenchment").compute({ pay: "30000", years: "5", months: "7" }).amount, 30000 / 30 * 15 * 6);
eq("retrench + notice", rule("retrenchment").compute({ pay: "30000", years: "5", months: "0", notice: true }).amount, 75000 + 30000);
eq("retrench <1y", rule("retrenchment").compute({ pay: "30000", years: "0", months: "8" }).amount, 0);
eq("LPG death + medical cap + property cap", rule("lpg-accident").compute({ deaths: "1", injured: "2", med: "600000", prop: "500000" }).amount, 600000 + 400000 + 200000);
eq("speed post delay", rule("speed-post").compute({ kind: "delay", fee: "90" }).amount, 90);
eq("speed post loss", rule("speed-post").compute({ kind: "loss", fee: "90" }).amount, 180);
eq("speed post loss cap", rule("speed-post").compute({ kind: "loss", fee: "700" }).amount, 1000);
eq("registered", rule("speed-post").compute({ kind: "reg" }).amount, 100);
eq("air domestic tier", rule("air-accident").compute({ route: "dom" }).amount, 2000000);
eq("air intl tier", rule("air-accident").compute({ route: "intl", sdr: "115" }).amount, 151880 * 115);
eq("air proven loss", rule("air-accident").compute({ route: "dom", loss: "5000000" }).amount, 5000000);
is("post consumer", C.isConsumer(rule("speed-post")));

// --- every rule produces a letter when money is owed, and every rule has a source URL
C.RULES.forEach(function (x) { is("source " + x.id, /^https:\/\//.test(x.source.url)); is("escalation " + x.id, x.escalate.length > 0); });
is("letter text", C.buildLetter(rule("credit-report"), rule("credit-report").compute({ filed: "2026-10-01", resolved: "2026-11-15" })).indexOf("₹1,500") > 0);

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
