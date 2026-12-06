/*!
 * Compensify — India's first open-source, cross-sector delay-compensation checker
 * Copyright (c) 2026 Dr. Jaideep Rao M.
 * MIT License — see LICENSE
 *
 * This file holds every rule and every calculation. It has no dependencies and runs
 * both in the browser (window.Compensify) and in Node (module.exports) so the
 * calculations can be tested.
 */
(function (root) {
  "use strict";

  var RULEBOOK_VERIFIED = "2026-12-06";
  var CURRENT_BANK_RATE = 6.25; // RBI Bank Rate after the MPC decision of 4 Dec 2026

  /* ---------------- date helpers (all dates are UTC midnight) ---------------- */
  var DAY = 86400000;
  function D(s) {
    if (s instanceof Date) return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split("-");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function addDays(d, n) { return new Date(d.getTime() + n * DAY); }
  function diffDays(a, b) { return Math.round((b.getTime() - a.getTime()) / DAY); }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmt(d) { return d ? d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear() : ""; }
  function today() { return D(new Date()); }

  // Bank holidays: every Sunday plus the 2nd and 4th Saturday (RBI-notified pattern),
  // plus any extra dates the user lists.
  function isBankOff(d, extra) {
    var dow = d.getUTCDay();
    if (dow === 0) return true;
    if (dow === 6) {
      var nth = Math.ceil(d.getUTCDate() / 7);
      if (nth === 2 || nth === 4) return true;
    }
    return !!(extra && extra[iso(d)]);
  }
  // Market / AMC working days: Monday to Friday, plus any extra holidays listed.
  function isMarketOff(d, extra) {
    var dow = d.getUTCDay();
    return dow === 0 || dow === 6 || !!(extra && extra[iso(d)]);
  }
  function addWorkingDays(start, n, kind, extra) {
    var off = kind === "bank" ? isBankOff : isMarketOff;
    var d = start;
    var added = 0;
    while (added < n) {
      d = addDays(d, 1);
      if (!off(d, extra)) added++;
    }
    return d;
  }
  // number of months "or part of a month" from start to end
  function monthsOrPart(start, end) {
    if (end <= start) return 0;
    var m = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
    var probe = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, start.getUTCDate()));
    if (probe > end) m--;
    probe = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, start.getUTCDate()));
    return probe < end ? m + 1 : m;
  }
  function parseHolidays(text) {
    var out = {};
    String(text || "").split(/[\s,;]+/).forEach(function (t) { if (D(t)) out[t] = true; });
    return out;
  }

  /* ---------------- money helpers ---------------- */
  function round2(x) { return Math.round(x * 100) / 100; }
  function inr(x) {
    var n = Math.round(x);
    var s = Math.abs(n).toString();
    var last3 = s.slice(-3);
    var rest = s.slice(0, -3);
    if (rest) last3 = "," + last3;
    rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    return (n < 0 ? "-" : "") + "₹" + rest + last3;
  }
  function num(v) { var x = parseFloat(v); return isFinite(x) ? x : NaN; }

  /* ---------------- shared escalation ladders ---------------- */
  var ESC = {
    rbi: [
      "Write to the bank's or lender's grievance officer, quoting the rule below and the amount owed.",
      "If there is no reply within 30 days, or the reply is unsatisfactory, file with the RBI Integrated Ombudsman at cms.rbi.org.in (free of charge)."
    ],
    irdai: [
      "Write to the insurer's grievance officer, quoting the rule below and the interest owed.",
      "If unresolved in 14 days, register the complaint on Bima Bharosa (bimabharosa.irdai.gov.in).",
      "Then approach the Insurance Ombudsman (cioins.co.in) — free of charge."
    ],
    sebi: [
      "Write to the fund house (AMC) or its registrar, or to the issue's registrar, quoting the rule below.",
      "If unresolved, file on SEBI SCORES (scores.sebi.gov.in); after that, Online Dispute Resolution at smartodr.in."
    ],
    dgca: [
      "Write to the airline's nodal officer (listed on the airline's website), quoting the CAR paragraph below.",
      "If unresolved, file on AirSewa (airsewa.gov.in).",
      "You may also file a consumer complaint on e-Daakhil (edaakhil.nic.in)."
    ],
    rera: [
      "Write to the promoter, quoting Section 18 and your agreement's possession date.",
      "File a complaint with your State RERA authority (online on the State RERA portal)."
    ],
    msme: [
      "Send the buyer a written demand quoting Sections 15–16 of the MSMED Act.",
      "File on MSME Samadhaan (samadhaan.msme.gov.in); the State Facilitation Council decides the case."
    ],
    tax: [
      "Check the refund intimation for the interest line; if it is missing or short, raise a grievance on the e-filing portal (incometax.gov.in → e-Nivaran).",
      "If unresolved, file on CPGRAMS (pgportal.gov.in)."
    ],
    gst: [
      "Write to the proper officer quoting Section 56 of the CGST Act and the dates below.",
      "Raise a grievance on the GST self-service portal (selfservice.gstsystem.in); High Courts regularly order this interest when it is withheld."
    ],
    epfo: [
      "Raise a grievance on EPFiGMS (epfigms.gov.in) quoting the claim ID and the 20-day limit.",
      "If unresolved, file on CPGRAMS (pgportal.gov.in); a District Consumer Commission can also award interest for delay."
    ],
    power: [
      "Complain to your DISCOM (call 1912) and note the complaint number and time.",
      "Claim the compensation in writing; if refused, file with the DISCOM's Consumer Grievance Redressal Forum (CGRF).",
      "If still unresolved, appeal to your State's Electricity (Vidyut) Ombudsman."
    ],
    trai: [
      "Complain to the telecom operator's complaint centre and note the docket number.",
      "If unresolved, appeal to the operator's Appellate Authority; you can also contact the National Consumer Helpline (1915 or consumerhelpline.gov.in)."
    ]
  };

  ESC.labour = [
    "Send the employer a written demand quoting the 30-day rule and the interest owed.",
    "Apply to the Controlling Authority for gratuity (the Assistant Labour Commissioner of your area), who can order payment with interest."
  ];
  ESC.company = [
    "Write to the company's registrar and share transfer agent (RTA) and its company secretary, quoting Section 127.",
    "For a listed company, file on SEBI SCORES (scores.sebi.gov.in).",
    "Dividends unpaid for seven years move to the IEPF; claim them at iepf.gov.in."
  ];
  ESC.pension = [
    "Write to the pension-paying branch and the bank's Centralised Pension Processing Centre (CPPC).",
    "If unresolved in 30 days, file with the RBI Integrated Ombudsman (cms.rbi.org.in); central pensioners can also use CPENGRAMS (pgportal.gov.in/pension)."
  ];
  ESC.fraud = [
    "Report at once to your bank (24x7 helpline or app) and note the complaint number and time.",
    "Report on the National Cyber Crime Portal (cybercrime.gov.in) or call 1930.",
    "If the bank does not resolve it in time, file with the RBI Integrated Ombudsman (cms.rbi.org.in)."
  ];
  // who the second-stage complaint goes to, and how long to wait first (firm = the wait is set by the rules)
  function esc(k, to, wait, firm) { ESC[k].to = to; ESC[k].wait = wait; ESC[k].firm = !!firm; }
  esc("rbi", "The RBI Ombudsman (file online at cms.rbi.org.in)", 30, true);
  esc("fraud", "The RBI Ombudsman (file online at cms.rbi.org.in)", 30, true);
  esc("pension", "The RBI Ombudsman (file online at cms.rbi.org.in)", 30, true);
  esc("irdai", "IRDAI Grievance Cell (Bima Bharosa) / The Insurance Ombudsman", 14, true);
  esc("sebi", "SEBI (file online on SCORES, scores.sebi.gov.in)", 21, true);
  esc("company", "SEBI (file online on SCORES, scores.sebi.gov.in)", 21, true);
  esc("dgca", "DGCA / Ministry of Civil Aviation (file on AirSewa, airsewa.gov.in)", 30, false);
  esc("rera", "The Real Estate Regulatory Authority of your State", 15, false);
  esc("msme", "The Micro and Small Enterprises Facilitation Council (file on MSME Samadhaan)", 15, false);
  esc("tax", "The Income Tax Department (CPGRAMS, pgportal.gov.in)", 30, false);
  esc("gst", "The jurisdictional GST Commissioner", 30, false);
  esc("epfo", "The Regional Provident Fund Commissioner (CPGRAMS, pgportal.gov.in)", 30, false);
  esc("power", "The Consumer Grievance Redressal Forum (CGRF) of your DISCOM", 15, false);
  esc("trai", "The Appellate Authority of your telecom operator", 30, false);
  esc("labour", "The Controlling Authority for gratuity (Assistant Labour Commissioner)", 30, false);

  /* ---------------- the rules ---------------- */
  // Payment-system turnaround times (RBI circular dated 20 Sep 2019, Annex)
  var PAYMENT_TYPES = {
    atm:        { label: "ATM or micro-ATM: account debited, cash not dispensed", tat: 5, te: "ATM/మైక్రో-ATM: ఖాతా నుండి డబ్బు తగ్గింది, నగదు రాలేదు" },
    upi_p2p:    { label: "UPI transfer: account debited, receiver not credited", tat: 1, te: "UPI బదిలీ: ఖాతా నుండి తగ్గింది, అవతలి వారికి జమ కాలేదు" },
    upi_merch:  { label: "UPI payment to a shop or website: debited, no confirmation", tat: 5, te: "దుకాణం/వెబ్‌సైట్‌కు UPI చెల్లింపు: తగ్గింది, నిర్ధారణ రాలేదు" },
    imps:       { label: "IMPS transfer: account debited, receiver not credited", tat: 1, te: "IMPS బదిలీ: ఖాతా నుండి తగ్గింది, అవతలి వారికి జమ కాలేదు" },
    card_card:  { label: "Card-to-card transfer: debited, receiver not credited", tat: 1, te: "కార్డు నుండి కార్డుకు బదిలీ: జమ కాలేదు" },
    card_pos:   { label: "Card at a shop (PoS), including cash at PoS: debited, no confirmation", tat: 5, te: "దుకాణంలో కార్డు (PoS): తగ్గింది, నిర్ధారణ రాలేదు" },
    aeps:       { label: "AEPS (Aadhaar) payment: debited, no confirmation to merchant", tat: 5, te: "AEPS (ఆధార్) చెల్లింపు: తగ్గింది, నిర్ధారణ రాలేదు" },
    nach:       { label: "NACH (auto-debit / ECS): delay in credit or reversal", tat: 1, te: "NACH (ఆటో-డెబిట్): జమ లేదా తిరిగి రావడంలో ఆలస్యం" },
    ppi_onus:   { label: "Wallet (PPI) on-us payment: debited, not completed", tat: 1, te: "వాలెట్ (PPI) చెల్లింపు: తగ్గింది, పూర్తి కాలేదు" }
  };


  // RERA interest: margin over SBI's highest MCLR set by each State's rules (null = enter the rate yourself)
  var RERA_STATES = {
    MH: { name: "Maharashtra", add: 2 }, KA: { name: "Karnataka", add: 2 }, TG: { name: "Telangana", add: 2 },
    HR: { name: "Haryana", add: 2 }, RJ: { name: "Rajasthan", add: 2 }, GJ: { name: "Gujarat", add: 2 },
    TN: { name: "Tamil Nadu", add: 2 }, WB: { name: "West Bengal", add: 2 }, AS: { name: "Assam", add: 2 },
    UP: { name: "Uttar Pradesh", add: 1 }, XX: { name: "Other State or UT — I will enter the rate", add: null }
  };

  // Electricity: guaranteed standards by State.
  // kind: hours = fixed amount per case if the hour limit is missed; days = amount per day late;
  //       perhour = amount per hour late up to a cap; perweek = amount per week (or part) late.
  var POWER_LABELS = {
    fuse: ["Fuse-off call not attended", "ఫ్యూజ్ పోయిన ఫిర్యాదు పట్టించుకోలేదు"],
    line: ["Overhead line or cable breakdown not repaired", "ఓవర్‌హెడ్ లైన్ / కేబుల్ బ్రేక్‌డౌన్"],
    ug: ["Underground cable breakdown not repaired", "భూగర్భ కేబుల్ బ్రేక్‌డౌన్"],
    dt: ["Distribution transformer failure not replaced", "ట్రాన్స్‌ఫార్మర్ వైఫల్యం"],
    sched: ["Scheduled outage longer than 12 hours", "షెడ్యూల్ కోత 12 గంటలకు మించింది"],
    recon: ["Supply not reconnected after I paid the dues", "బకాయి చెల్లించినా సరఫరా పునరుద్ధరించలేదు"],
    volt: ["Voltage problem not fixed (no network expansion needed)", "వోల్టేజ్ సమస్య పరిష్కరించలేదు"],
    meter: ["Faulty meter (slow, fast or stuck) not inspected", "లోపభూయిష్ట మీటర్ తనిఖీ చేయలేదు"],
    conn: ["New connection not released (from existing network)", "కొత్త కనెక్షన్ ఇవ్వలేదు"],
    title: ["Change of name (title transfer) not done", "పేరు మార్పు చేయలేదు"],
    shift: ["Meter or service line not shifted", "మీటర్ / సర్వీస్ లైన్ మార్చలేదు"]
  };
  var POWER_INPUT = { fuse: "h", line: "h", ug: "h", dt: "h", sched: "h", recon: "h", volt: "d", meter: "d", conn: "d", title: "d", shift: "d" };
  var POWER_BY = {
    TG: { name: "Telangana", reg: "TSERC (now TGERC) Regulation No. 5 of 2016 — Licensees' Standards of Performance",
      url: "https://tgerc.telangana.gov.in/final.php",
      note: "Supply-on-request rules were amended in 2026, so check the latest timelines for new connections.",
      rows: {
        fuse: { kind: "hours", u: 4, r: 8, single: 200, many: 100 }, line: { kind: "hours", u: 6, r: 24, single: 200, many: 100 },
        ug: { kind: "hours", u: 12, r: 48, single: 200, many: 100 }, dt: { kind: "hours", u: 24, r: 48, single: 400, many: 200 },
        sched: { kind: "hours", u: 12, r: 12, single: 400, many: 200 }, recon: { kind: "hours", u: 4, r: 12, single: 200 },
        volt: { kind: "days", u: 10, r: 10, single: 200, many: 100 }, meter: { kind: "days", u: 7, r: 15, single: 200 },
        conn: { kind: "days", u: 30, r: 30, single: 200 }, title: { kind: "days", u: 7, r: 7, single: 200 }, shift: { kind: "days", u: 7, r: 7, single: 200 }
      } },
    AP: { name: "Andhra Pradesh", reg: "APERC Licensees' Standards of Performance (guaranteed standards published in the APCPDCL citizen charter)",
      url: "https://apcpdcl.in/citizen-charter.php",
      rows: {
        fuse: { kind: "hours", u: 4, r: 12, single: 100, many: 50 }, line: { kind: "hours", u: 6, r: 24, single: 100, many: 50 },
        ug: { kind: "hours", u: 12, r: 48, single: 100, many: 50 }, dt: { kind: "hours", u: 24, r: 48, single: 200, many: 100 },
        sched: { kind: "hours", u: 12, r: 12, single: 200, many: 100 },
        volt: { kind: "days", u: 10, r: 10, single: 100, many: 50 }, meter: { kind: "days", u: 7, r: 15, single: 100 },
        title: { kind: "days", u: 7, r: 7, single: 100 }
      } },
    MH: { name: "Maharashtra", reg: "MERC (Electricity Supply Code and Standards of Performance) Regulations, 2021",
      url: "https://merc.gov.in/?p=4174",
      note: "In metro areas a new connection from the existing network is due in 3 days. New-connection compensation is capped at twice the service connection charge.",
      rows: {
        fuse: { kind: "perhour", u: 3, r: 18, single: 50, cap: 500 }, recon: { kind: "perhour", u: 4, r: 12, single: 50, cap: 250 },
        conn: { kind: "perweek", u: 7, r: 15, single: 50 }
      } }
  };
  var POWER_OPTS = Object.keys(POWER_LABELS).map(function (k) { return { value: k, label: POWER_LABELS[k][0], label_te: POWER_LABELS[k][1] }; });

  var RULES = [
    /* 1 ---------------------------------------------------------------- */
    {
      id: "failed-payment",
      sector: "Banking & payments",
      sector_te: "బ్యాంకింగ్ & చెల్లింపులు",
      title: "Failed ATM, UPI, IMPS, card or AEPS transaction",
      title_te: "విఫలమైన ATM, UPI, IMPS, కార్డు లేదా AEPS లావాదేవీ",
      blurb: "₹100 for every day the reversal is late",
      blurb_te: "తిరిగి జమ ఆలస్యమైన ప్రతి రోజుకు ₹100",
      regulator: "RBI",
      source: {
        name: "RBI circular DPSS.CO.PD No.629/02.01.014/2019-20, 20 Sep 2019 — Harmonisation of TAT and customer compensation for failed transactions (Annex)",
        url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11693&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "ptype", type: "select", label: "What happened?", label_te: "ఏమి జరిగింది?", options: Object.keys(PAYMENT_TYPES).map(function (k) { return { value: k, label: PAYMENT_TYPES[k].label, label_te: PAYMENT_TYPES[k].te }; }) },
        { id: "txn", type: "date", label: "Transaction date", label_te: "లావాదేవీ తేదీ", required: true },
        { id: "fixed", type: "date", label: "Date the money was reversed or credited (leave blank if still pending)", label_te: "డబ్బు తిరిగి జమ అయిన తేదీ (ఇంకా రాకపోతే ఖాళీగా వదలండి)" },
        { id: "amount", type: "number", label: "Transaction amount (₹, for your letter)", label_te: "లావాదేవీ మొత్తం (₹, లేఖ కోసం)" }
      ],
      compute: function (v) {
        var t = PAYMENT_TYPES[v.ptype] || PAYMENT_TYPES.atm;
        var txn = D(v.txn);
        if (!txn) return { error: "Enter the transaction date." };
        var due = addDays(txn, t.tat); // T is the calendar date of the transaction
        var pending = !D(v.fixed);
        var end = pending ? today() : D(v.fixed);
        var late = Math.max(0, diffDays(due, end));
        var res = {
          amount: late * 100, lateDays: late, due: due, pending: pending,
          lines: [
            "Deadline (T+" + t.tat + "): " + fmt(due),
            (pending ? "Still pending as of " : "Reversed or credited on ") + fmt(end),
            "Days late: " + late + " × ₹100 = " + inr(late * 100)
          ],
          notes: [
            "T is the calendar date of the transaction, so weekends and holidays count.",
            "The bank must credit this compensation on its own, without waiting for your complaint."
          ]
        };
        if (pending) res.notes.unshift("Still pending: ₹100 more is added for every further day.");
        res.letter = {
          subject: "Compensation for failed transaction dated " + fmt(txn) + " under RBI TAT circular of 20 Sep 2019",
          facts: [
            t.label + (num(v.amount) > 0 ? ", amount " + inr(num(v.amount)) : "") + ", on " + fmt(txn) + ".",
            "Under the RBI circular dated 20 September 2019, the reversal was due by T+" + t.tat + ", that is " + fmt(due) + ".",
            pending ? "As of today the amount has still not been reversed or credited." : "The amount was reversed or credited only on " + fmt(end) + "."
          ],
          ask: "Please credit compensation of " + inr(late * 100) + " (₹100 per day for " + late + " days of delay" + (pending ? ", continuing until the amount is reversed" : "") + ") to my account within 7 days."
        };
        return res;
      }
    },

    /* 2 ---------------------------------------------------------------- */
    {
      id: "property-documents",
      sector: "Banking & payments",
      sector_te: "బ్యాంకింగ్ & చెల్లింపులు",
      title: "Property documents not returned after loan closure",
      title_te: "రుణం తీర్చిన తర్వాత ఆస్తి పత్రాలు తిరిగి ఇవ్వలేదు",
      blurb: "₹5,000 for every day beyond 30 days",
      blurb_te: "30 రోజుల తర్వాత ప్రతి రోజుకు ₹5,000",
      regulator: "RBI",
      source: {
        name: "RBI circular RBI/2023-24/60, 13 Sep 2023 — Release of movable / immovable property documents (para 6); carried into RBI's Responsible Business Conduct Directions, 2025",
        url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12535&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "repaid", type: "date", label: "Date the loan was fully repaid or settled", label_te: "రుణం పూర్తిగా తీర్చిన తేదీ", required: true },
        { id: "released", type: "date", label: "Date documents were released (blank if still pending)", label_te: "పత్రాలు తిరిగి ఇచ్చిన తేదీ (ఇంకా రాకపోతే ఖాళీగా)" },
        { id: "lost", type: "check", label: "The lender says the documents were lost or damaged", label_te: "పత్రాలు పోయాయని లేదా పాడయ్యాయని బ్యాంకు చెబుతోంది" }
      ],
      compute: function (v) {
        var repaid = D(v.repaid);
        if (!repaid) return { error: "Enter the date the loan was fully repaid." };
        // The circular applies where release of documents falls due on or after 1 Dec 2023
        if (addDays(repaid, 30) < D("2023-12-01")) return { error: "This rule applies only where release of the documents fell due on or after 1 December 2023." };
        var allowed = v.lost ? 60 : 30;
        var due = addDays(repaid, allowed);
        var pending = !D(v.released);
        var end = pending ? today() : D(v.released);
        var late = Math.max(0, diffDays(due, end));
        var res = {
          amount: late * 5000, lateDays: late, due: due, pending: pending,
          lines: [
            "Deadline (" + allowed + " days" + (v.lost ? ", including 30 extra days for lost documents" : "") + "): " + fmt(due),
            (pending ? "Still pending as of " : "Released on ") + fmt(end),
            "Days late: " + late + " × ₹5,000 = " + inr(late * 5000)
          ],
          notes: [
            "Applies to banks, NBFCs including housing finance companies, co-operative banks and ARCs.",
            "Compensation is payable where the delay is due to the lender; the lender must write to you giving the reason for any delay."
          ]
        };
        if (v.lost) res.notes.push("For lost or damaged documents the lender must also bear the cost of getting duplicate or certified copies.");
        if (pending) res.notes.unshift("Still pending: ₹5,000 more is added for every further day.");
        res.letter = {
          subject: "Compensation for delay in release of property documents — RBI circular of 13 Sep 2023",
          facts: [
            "I fully repaid my loan on " + fmt(repaid) + ".",
            "Under the RBI circular dated 13 September 2023, the original documents had to be released and charges removed within " + allowed + " days, that is by " + fmt(due) + ".",
            pending ? "As of today the documents have still not been released." : "The documents were released only on " + fmt(end) + "."
          ],
          ask: "Please pay compensation of " + inr(late * 5000) + " (₹5,000 per day for " + late + " days" + (pending ? ", continuing until release" : "") + ") within 7 days, and give me the reasons for the delay in writing."
        };
        return res;
      }
    },

    /* 3 ---------------------------------------------------------------- */
    {
      id: "card-closure",
      sector: "Banking & payments",
      sector_te: "బ్యాంకింగ్ & చెల్లింపులు",
      title: "Credit card not closed on request",
      title_te: "అభ్యర్థించినా క్రెడిట్ కార్డు మూసివేయలేదు",
      blurb: "₹500 for every day beyond 7 working days",
      blurb_te: "7 పని దినాల తర్వాత ప్రతి రోజుకు ₹500",
      regulator: "RBI",
      source: {
        name: "RBI Master Direction — Credit Card and Debit Card – Issuance and Conduct Directions, 2022, para 8(a) (as amended 7 Mar 2024); carried into RBI's 2025 card directions",
        url: "https://rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=12620"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "req", type: "date", label: "Date you asked for closure (all dues cleared)", label_te: "మూసివేత కోరిన తేదీ (బకాయిలు అన్నీ చెల్లించారు)", required: true },
        { id: "closed", type: "date", label: "Date the card was actually closed (blank if still open)", label_te: "కార్డు మూసివేసిన తేదీ (ఇంకా తెరిచి ఉంటే ఖాళీగా)" },
        { id: "hol", type: "text", label: "Bank holidays in between, other than Sundays and 2nd/4th Saturdays (dates as YYYY-MM-DD, optional)", label_te: "మధ్యలో ఇతర బ్యాంకు సెలవులు (YYYY-MM-DD, ఐచ్ఛికం)" }
      ],
      compute: function (v) {
        var req = D(v.req);
        if (!req) return { error: "Enter the date you asked for closure." };
        var due = addWorkingDays(req, 7, "bank", parseHolidays(v.hol));
        var pending = !D(v.closed);
        var end = pending ? today() : D(v.closed);
        var late = Math.max(0, diffDays(due, end));
        var res = {
          amount: late * 500, lateDays: late, due: due, pending: pending,
          lines: [
            "Deadline (7 working days): " + fmt(due),
            (pending ? "Still open as of " : "Closed on ") + fmt(end),
            "Days late: " + late + " × ₹500 = " + inr(late * 500)
          ],
          notes: [
            "The 7 working days skip Sundays and the 2nd and 4th Saturdays; add any other bank holidays in the box above.",
            "The penalty runs per calendar day, and only if there is no outstanding amount on the card.",
            "Each card counts separately."
          ]
        };
        if (pending) res.notes.unshift("Still open: ₹500 more is added for every further day.");
        res.letter = {
          subject: "Penalty for delay in closing credit card — RBI Card Directions para 8(a)",
          facts: [
            "On " + fmt(req) + " I asked for my credit card to be closed. There were no dues outstanding.",
            "Under para 8(a) of the RBI Master Direction on credit and debit cards, closure had to be completed within seven working days, that is by " + fmt(due) + ".",
            pending ? "As of today the card has still not been closed." : "The card was closed only on " + fmt(end) + "."
          ],
          ask: "Please pay the penalty of " + inr(late * 500) + " (₹500 per calendar day for " + late + " days" + (pending ? ", continuing until closure" : "") + ") and confirm closure in writing."
        };
        return res;
      }
    },

    /* 4 ---------------------------------------------------------------- */
    {
      id: "credit-report",
      sector: "Banking & payments",
      sector_te: "బ్యాంకింగ్ & చెల్లింపులు",
      title: "Wrong entry in CIBIL or credit report not corrected",
      title_te: "CIBIL / క్రెడిట్ రిపోర్ట్‌లో తప్పు సరిచేయలేదు",
      blurb: "₹100 for every day beyond 30 days",
      blurb_te: "30 రోజుల తర్వాత ప్రతి రోజుకు ₹100",
      regulator: "RBI",
      source: {
        name: "RBI circular RBI/2023-24/72, 26 Oct 2023 — Framework for compensation to customers for delayed updation / rectification of credit information",
        url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "filed", type: "date", label: "Date you first filed the complaint with the lender or credit bureau", label_te: "రుణదాత లేదా క్రెడిట్ బ్యూరోకు మొదట ఫిర్యాదు చేసిన తేదీ", required: true },
        { id: "resolved", type: "date", label: "Date it was resolved (blank if still pending)", label_te: "పరిష్కరించిన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" }
      ],
      compute: function (v) {
        var filed = D(v.filed);
        if (!filed) return { error: "Enter the date you filed the complaint." };
        var due = addDays(filed, 30);
        var pending = !D(v.resolved);
        var end = pending ? today() : D(v.resolved);
        var late = Math.max(0, diffDays(due, end));
        var res = {
          amount: late * 100, lateDays: late, due: due, pending: pending,
          lines: [
            "Deadline (30 calendar days): " + fmt(due),
            (pending ? "Still pending as of " : "Resolved on ") + fmt(end),
            "Days late: " + late + " × ₹100 = " + inr(late * 100)
          ],
          notes: [
            "The lender and the credit bureau together get 30 days; whichever caused the delay pays.",
            "Compensation must reach your bank account within 5 working days of the complaint being resolved."
          ]
        };
        if (pending) res.notes.unshift("Still pending: ₹100 more is added for every further day.");
        res.letter = {
          subject: "Compensation for delay in correcting my credit information — RBI circular of 26 Oct 2023",
          facts: [
            "On " + fmt(filed) + " I filed a complaint to correct my credit information.",
            "Under the RBI framework dated 26 October 2023, it had to be resolved within 30 calendar days, that is by " + fmt(due) + ".",
            pending ? "As of today it has still not been resolved." : "It was resolved only on " + fmt(end) + "."
          ],
          ask: "Please credit compensation of " + inr(late * 100) + " (₹100 per day for " + late + " days" + (pending ? ", continuing until resolution" : "") + ") to my bank account."
        };
        return res;
      }
    },


    /* 4b --------------------------------------------------------------- */
    {
      id: "deceased-claim",
      sector: "Banking & payments",
      sector_te: "బ్యాంకింగ్ & చెల్లింపులు",
      title: "Bank slow to settle a deceased family member's account or locker",
      title_te: "మరణించిన కుటుంబ సభ్యుని ఖాతా / లాకర్ క్లెయిమ్ బ్యాంకు ఆలస్యం",
      blurb: "Bank Rate + 4% interest, or ₹5,000 a day for lockers",
      blurb_te: "బ్యాంక్ రేట్ + 4% వడ్డీ, లాకర్‌కు రోజుకు ₹5,000",
      regulator: "RBI",
      source: {
        name: "RBI (Settlement of Claims in respect of Deceased Customers of Banks) Directions, 2025, 26 Sep 2025 (paras 31–34); banks to implement by 31 Mar 2026",
        url: "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12901&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "kind", type: "select", label: "What is the claim for?", label_te: "క్లెయిమ్ దేనికి?", options: [
          { value: "dep", label: "Deposit accounts (savings, current, FD)", label_te: "డిపాజిట్ ఖాతాలు (సేవింగ్స్, కరెంట్, FD)" },
          { value: "locker", label: "Safe deposit locker or articles in safe custody", label_te: "సేఫ్ డిపాజిట్ లాకర్ లేదా భద్రపరిచిన వస్తువులు" }
        ] },
        { id: "docs", type: "date", label: "Date the bank received all the required documents", label_te: "అవసరమైన అన్ని పత్రాలు బ్యాంకుకు అందిన తేదీ", required: true },
        { id: "done", type: "date", label: "Deposits: date the money was paid · Locker: date the bank fixed the inventory date (blank if still pending)", label_te: "డబ్బు చెల్లించిన / లాకర్ తేదీ నిర్ణయించిన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" },
        { id: "amount", showIf: function (v) { return v.kind !== "locker"; }, type: "number", label: "Claim amount (₹)", label_te: "క్లెయిమ్ మొత్తం (₹)" },
        { id: "rate", showIf: function (v) { return v.kind !== "locker"; }, type: "number", label: "RBI Bank Rate % (6.25 since 4 Dec 2026 — change if your period differs)", label_te: "RBI బ్యాంక్ రేట్ %", default: String(CURRENT_BANK_RATE) }
      ],
      compute: function (v) {
        var docs = D(v.docs);
        if (!docs) return { error: "Enter the date all documents were received." };
        var due = addDays(docs, 15);
        var pending = !D(v.done);
        var end = pending ? today() : D(v.done);
        var late = Math.max(0, diffDays(due, end));
        var res, amount;
        if (v.kind === "locker") {
          amount = late * 5000;
          res = {
            amount: amount, lateDays: late, due: due, pending: pending,
            lines: ["Deadline (15 calendar days): " + fmt(due), (pending ? "Still pending as of " : "Inventory date fixed on ") + fmt(end), "Days late: " + late + " × ₹5,000 = " + inr(amount)],
            notes: ["Within 15 days the bank must process the claim and tell you the date for taking an inventory of the locker or articles."]
          };
        } else {
          var amt = num(v.amount);
          if (!(amt > 0)) return { error: "Enter the claim amount." };
          var rate = num(v.rate); if (!isFinite(rate)) rate = CURRENT_BANK_RATE;
          amount = round2(amt * (rate + 4) / 100 * late / 365);
          res = {
            amount: amount, lateDays: late, due: due, pending: pending,
            lines: ["Deadline (15 calendar days): " + fmt(due), (pending ? "Still unpaid as of " : "Paid on ") + fmt(end), "Rate: Bank Rate " + rate + "% + 4% = " + (rate + 4) + "% a year (this is the minimum)", inr(amt) + " × " + (rate + 4) + "% × " + late + "/365 = " + inr(amount)],
            notes: ["Payable where the delay is caused by the bank. The bank must use RBI's standard claim forms and cannot ask for a succession certificate below its threshold (at least ₹15 lakh)."]
          };
        }
        res.notes.push("Covers all commercial and co-operative banks. Government schemes run through banks, such as PPF and SCSS, follow their own rules.");
        if (pending) res.notes.unshift("Still pending: the amount keeps growing every day.");
        res.letter = {
          subject: "Compensation for delay in settling deceased customer's claim — RBI Directions 2025",
          facts: [
            "All documents for the claim on the " + (v.kind === "locker" ? "safe deposit locker / articles in safe custody" : "deposit accounts") + " of the deceased customer were submitted and received on " + fmt(docs) + ".",
            "Under the RBI (Settlement of Claims in respect of Deceased Customers of Banks) Directions, 2025, this had to be completed within 15 calendar days, that is by " + fmt(due) + ".",
            pending ? "As of today it has not been completed." : "It was completed only on " + fmt(end) + "."
          ],
          ask: "Please pay compensation of " + inr(amount) + (v.kind === "locker" ? " (₹5,000 per day for " + late + " days)" : " at Bank Rate plus 4% for " + late + " days") + (pending ? ", continuing until completion" : "") + "."
        };
        return res;
      }
    },
    /* 4c --------------------------------------------------------------- */
    {
      id: "unauthorised-txn",
      sector: "Banking & payments",
      title: "Money taken by fraud or an unauthorised transaction",
      blurb: "Bank must return it in full if you report in time",
      regulator: "RBI",
      source: {
        name: "RBI circular DBR.No.Leg.BC.78/09.07.005/2017-18, 6 Jul 2017 (transactions up to 31 Dec 2026); RBI Responsible Business Conduct Third Amendment Directions, 24 Jun 2026 (transactions from 1 Jan 2027)",
        url: "https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=13543"
      },
      escalate: ESC.fraud,
      fields: [
        { id: "when", type: "date", label: "Date of the transaction", required: true },
        { id: "cause", type: "select", label: "How did it happen?", options: [
          { value: "third", label: "Neither I nor the bank was at fault (data breach, skimming, hacked merchant)" },
          { value: "bank", label: "The bank's fault (system failure, bank staff, bank negligence)" },
          { value: "self", label: "I was tricked: I shared an OTP or PIN, or approved the payment under pressure" }
        ] },
        { id: "amount", type: "number", label: "Amount lost (₹)", required: true },
        { id: "days", showIf: function (v) { return v.cause !== "bank"; }, type: "number", label: "Days taken to report it to the bank after the alert (working days for 2026 transactions, calendar days from 2027)", required: true },
        { id: "acct", showIf: function (v) { var d = D(v.when); return v.cause === "third" && !(d && d >= D("2027-01-01")); }, type: "select", label: "Type of account", options: [
          { value: "sav", label: "Savings account, wallet, or credit card with limit up to ₹5 lakh" },
          { value: "bsbd", label: "Basic savings (BSBD / zero-balance) account" },
          { value: "other", label: "Other current or overdraft account, or credit card with limit above ₹5 lakh" }
        ] },
        { id: "recovered", showIf: function (v) { return v.cause === "self"; }, type: "number", label: "Amount already recovered, if any (₹)" }
      ],
      compute: function (v) {
        var when = D(v.when), amt = num(v.amount);
        if (!when) return { error: "Enter the date of the transaction." };
        if (!(amt > 0)) return { error: "Enter the amount lost." };
        var isNew = when >= D("2027-01-01");
        var days = num(v.days);
        if (v.cause !== "bank" && !(days >= 0)) return { error: "Enter the days taken to report." };
        var owed = 0, lines = [], notes = [], info = false;
        var src = isNew ? { name: "RBI (Commercial Banks – Responsible Business Conduct) Third Amendment Directions, 2026, 24 Jun 2026 (paras 76K–76T) — for transactions from 1 Jan 2027", url: "https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=13543" }
                        : { name: "RBI circular DBR.No.Leg.BC.78/09.07.005/2017-18, 6 Jul 2017 — Limiting Liability of Customers in Unauthorised Electronic Banking Transactions", url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040" };
        if (v.cause === "bank") {
          owed = amt; lines = ["Bank's fault: your liability is zero, whether or not you reported it.", "Bank must return: " + inr(amt)];
        } else if (v.cause === "third") {
          if (isNew) {
            if (days <= 5) { owed = amt; lines = ["Reported within 5 calendar days: your liability is zero.", "Bank must return: " + inr(amt)]; }
            else { info = true; lines = ["Reported after 5 calendar days: your liability is decided by the bank's own board-approved policy."]; }
          } else {
            var cap = v.acct === "bsbd" ? 5000 : v.acct === "other" ? 25000 : 10000;
            if (days <= 3) { owed = amt; lines = ["Reported within 3 working days: your liability is zero.", "Bank must return: " + inr(amt)]; }
            else if (days <= 7) { var mine = Math.min(amt, cap); owed = amt - mine; lines = ["Reported in 4–7 working days: your liability is the transaction value or " + inr(cap) + ", whichever is lower = " + inr(mine), "Bank must return: " + inr(amt) + " − " + inr(mine) + " = " + inr(owed)]; }
            else { info = true; lines = ["Reported after 7 working days: your liability is decided by the bank's own board-approved policy."]; }
          }
        } else {
          if (isNew) {
            var rec = num(v.recovered); if (!(rec > 0)) rec = 0;
            var net = Math.max(0, amt - rec);
            if (amt <= 50000 && days <= 5) { owed = round2(Math.min(0.85 * net, 25000)); lines = ["Loss up to ₹50,000, reported within 5 calendar days: compensation is 85% of the net loss or ₹25,000, whichever is less.", "85% of " + inr(net) + " = " + inr(0.85 * net) + " → compensation " + inr(owed)]; notes.push("This compensation is available once in a lifetime, to individuals, and you must also report on cybercrime.gov.in or 1930 within the 5 days. It is paid within 5 days of a complete application."); }
            else { info = true; lines = ["You bear the loss up to the time you reported it; any loss after you reported is the bank's.", amt > 50000 ? "The small-value compensation applies only to losses up to ₹50,000." : "The small-value compensation needs a report within 5 calendar days."]; }
          } else {
            info = true; lines = ["Where the loss is due to your own negligence, you bear it up to the time you reported it; any loss after reporting is the bank's.", "From 1 January 2027 a new RBI rule gives part-compensation for small losses of this kind."];
          }
        }
        notes.push("The burden of proving that you were at fault lies on the bank.");
        notes.push(isNew ? "The bank must resolve the complaint within 45 days (60 for cross-border); a credit card dispute gets a provisional reversal within 5 days." : "The bank must credit the amount provisionally within 10 working days of your report and settle the complaint within 90 days.");
        var res = { amount: owed, info: info && !owed, lines: lines, notes: notes, source: src };
        res.letter = {
          subject: "Reversal of unauthorised / fraudulent transaction dated " + fmt(when),
          facts: ["On " + fmt(when) + " an amount of " + inr(amt) + " was debited from my account in a transaction I did not authorise.", "I reported it to the bank" + (v.cause === "bank" ? "." : " within " + days + " day(s) of the alert."), "Under the RBI rules on customer liability, the burden of proving customer liability lies on the bank."],
          ask: "Please credit " + inr(owed) + " to my account, value-dated to the date of the transaction."
        };
        return res;
      }
    },

    /* 4d --------------------------------------------------------------- */
    {
      id: "locker-loss",
      sector: "Banking & payments",
      title: "Bank locker contents lost to theft, fire or staff fraud",
      blurb: "Bank owes up to 100 times the annual locker rent",
      regulator: "RBI",
      source: {
        name: "RBI circular DOR.LEG.REC/40/09.07.005/2021-22, 18 Aug 2021 — Safe Deposit Locker / Safe Custody Article Facility, Revised Instructions (para 7.2)",
        url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12146&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "rent", type: "number", label: "Annual locker rent now charged (₹)", required: true },
        { id: "loss", type: "number", label: "Value of what was lost (₹, optional)" }
      ],
      compute: function (v) {
        var rent = num(v.rent);
        if (!(rent > 0)) return { error: "Enter the annual locker rent." };
        var cap = rent * 100, loss = num(v.loss);
        var owed = loss > 0 ? Math.min(loss, cap) : cap;
        return {
          amount: owed,
          lines: ["Bank's liability: 100 × " + inr(rent) + " = " + inr(cap), loss > 0 ? "Your loss: " + inr(loss) + " → payable " + inr(owed) : "Payable up to " + inr(cap)],
          notes: ["Applies when contents are lost through fire, theft, burglary, robbery, dacoity, building collapse, or fraud by the bank's employees.", "The bank is not liable for natural calamities such as earthquake or flood, or for your own negligence.", "Losses above the cap can still be claimed in a consumer commission by proving the bank's negligence."],
          letter: { subject: "Compensation for loss of locker contents — RBI locker instructions of 18 Aug 2021, para 7.2", facts: ["The contents of my safe deposit locker were lost in an incident for which the bank is responsible under para 7.2.", "The prevailing annual rent of the locker is " + inr(rent) + "."], ask: "Please pay " + inr(owed) + ", being the bank's liability of up to one hundred times the annual rent." }
        };
      }
    },

    /* 5 ---------------------------------------------------------------- */
    {
      id: "insurance-claim",
      sector: "Insurance",
      sector_te: "బీమా",
      title: "Insurance claim paid late",
      title_te: "బీమా క్లెయిమ్ ఆలస్యంగా చెల్లించారు",
      blurb: "Interest at Bank Rate + 2% from the date you told the insurer",
      blurb_te: "సమాచారం ఇచ్చిన రోజు నుండి బ్యాంక్ రేట్ + 2% వడ్డీ",
      regulator: "IRDAI",
      source: {
        name: "IRDAI (Protection of Policyholders' Interests, Operations and Allied Matters of Insurers) Regulations, 2024; Master Circular on Protection of Policyholders' Interests, 5 Sep 2024 (IRDAI/PP&GR/CIR/MISC/117/9/2024); Master Circular on Health Insurance Business, 29 May 2024",
        url: "https://irdai.gov.in/web/guest/document-detail?documentId=5625747"
      },
      escalate: ESC.irdai,
      fields: [
        { id: "kind", type: "select", label: "Type of claim", label_te: "క్లెయిమ్ రకం", options: [
          { value: "health", label: "Health insurance — reimbursement claim", label_te: "ఆరోగ్య బీమా — రీయింబర్స్‌మెంట్ క్లెయిమ్" },
          { value: "life", label: "Life insurance — death claim, no investigation", label_te: "జీవిత బీమా — మరణ క్లెయిమ్, విచారణ లేకుండా" },
          { value: "life_inv", label: "Life insurance — death claim with investigation", label_te: "జీవిత బీమా — మరణ క్లెయిమ్, విచారణతో" },
          { value: "general", label: "General insurance (motor, home, etc.) — after survey report", label_te: "సాధారణ బీమా (వాహనం, ఇల్లు మొ.) — సర్వే నివేదిక తర్వాత" },
          { value: "maturity", label: "Life insurance — maturity, survival benefit or annuity not paid on the due date" },
          { value: "cashless", label: "Health — hospital discharge held up waiting for cashless approval" }
        ] },
        { id: "amount", showIf: function (v) { return v.kind !== "cashless"; }, type: "number", label: "Claim amount paid (₹)", label_te: "చెల్లించిన క్లెయిమ్ మొత్తం (₹)", required: true },
        { id: "intimation", showIf: function (v) { return v.kind !== "cashless" && v.kind !== "maturity"; }, type: "date", label: "Date you first told the insurer about the claim (intimation)", label_te: "బీమా సంస్థకు మొదట తెలిపిన తేదీ", required: true },
        { id: "clock", showIf: function (v) { return v.kind === "health" || v.kind === "general" || v.kind === "maturity"; }, type: "date", label: "Health: date of the last document submitted · General: date of the survey report · Maturity: the due date", label_te: "ఆరోగ్యం: చివరి పత్రం ఇచ్చిన తేదీ · సాధారణ: సర్వే నివేదిక తేదీ" },
        { id: "paid", showIf: function (v) { return v.kind !== "cashless"; }, type: "date", label: "Date the claim money reached you (blank if still unpaid)", label_te: "క్లెయిమ్ డబ్బు అందిన తేదీ (ఇంకా రాకపోతే ఖాళీగా)" },
        { id: "short", showIf: function (v) { return v.kind === "health"; }, type: "check", label: "Health: use the 15-day clock from claim submission (5 Sep 2024 circular) instead of 30 days from the last document", label_te: "ఆరోగ్యం: 30 రోజులకు బదులు 15 రోజుల గడువు వాడండి" },
        { id: "rate", type: "number", label: "RBI Bank Rate % (6.25 since 4 Dec 2026 — change if your period differs)", label_te: "RBI బ్యాంక్ రేట్ %", default: String(CURRENT_BANK_RATE) }
      ],
      compute: function (v) {
        if (v.kind === "cashless") {
          return { amount: 0, info: true,
            lines: ["The insurer must give final cashless authorisation within 3 hours of the hospital's discharge request (and pre-authorisation within 1 hour)."],
            notes: ["If it takes longer than 3 hours, any extra amount the hospital charges because of the wait is borne by the insurer, from its shareholders' fund.", "Ask the hospital for the time it sent the discharge request and the time approval arrived; claim the extra charges from the insurer in writing."] };
        }
        var amt = num(v.amount);
        var intim = v.kind === "maturity" ? D(v.clock) : D(v.intimation);
        if (!(amt > 0)) return { error: "Enter the claim amount." };
        if (!intim) return { error: v.kind === "maturity" ? "Enter the due date of the benefit." : "Enter the intimation date." };
        var rate = num(v.rate); if (!isFinite(rate)) rate = CURRENT_BANK_RATE;
        var start, allowed, rule;
        var mat = v.kind === "maturity";
        if (mat) { start = intim; allowed = 0; rule = "on the due date"; }
        else if (v.kind === "life") { start = intim; allowed = 15; rule = "15 days from intimation"; }
        else if (v.kind === "life_inv") { start = intim; allowed = 45; rule = "45 days from intimation, investigation included"; }
        else if (v.kind === "general") {
          start = D(v.clock); allowed = 7; rule = "7 days from the survey report";
          if (!start) return { error: "Enter the date of the survey report." };
        } else {
          start = D(v.clock) || intim;
          if (v.short) { allowed = 15; rule = "15 days from claim submission"; }
          else { allowed = 30; rule = "30 days from the last necessary document"; }
        }
        var due = addDays(start, allowed);
        var pending = !D(v.paid);
        var end = pending ? today() : D(v.paid);
        if (end <= due) {
          return {
            amount: 0, lateDays: 0, due: due, pending: pending, onTime: true,
            lines: ["Deadline (" + rule + "): " + fmt(due), (pending ? "Today is " : "Paid on ") + fmt(end) + " — within the deadline."],
            notes: ["No interest is due yet." + (pending ? " If payment comes after " + fmt(due) + ", interest becomes due from the intimation date." : "")]
          };
        }
        var interestDays = diffDays(intim, end);
        var r = (rate + 2) / 100;
        var interest = round2(amt * r * interestDays / 365);
        var res = {
          amount: interest, lateDays: diffDays(due, end), due: due, pending: pending,
          lines: [
            "Deadline (" + rule + "): " + fmt(due),
            (pending ? "Still unpaid as of " : "Paid on ") + fmt(end),
            "Interest rate: Bank Rate " + rate + "% + 2% = " + (rate + 2) + "% a year",
            "Interest from " + (mat ? "the due date " : "intimation ") + fmt(intim) + " to " + fmt(end) + ": " + interestDays + " days",
            inr(amt) + " × " + (rate + 2) + "% × " + interestDays + "/365 = " + inr(interest)
          ],
          notes: [
            "Once the deadline is missed, interest runs from the date of intimation to the date of payment, and the insurer must pay it on its own along with the claim.",
            "The Bank Rate is set by the RBI and changes with policy decisions; the IRDAI text does not say which date's rate to use, so check the rate for your period.",
            "Health reimbursement timelines differ between the two 2024 IRDAI circulars (30 days from the last document, or 15 days from submission); the tick box lets you use either."
          ]
        };
        if (pending) res.notes.unshift("Still unpaid: interest keeps growing every day.");
        res.letter = {
          subject: "Interest on delayed claim settlement — IRDAI PPHI Regulations 2024",
          facts: [
            (mat ? "My policy benefit fell due on " : "I intimated my claim on ") + fmt(intim) + ". The amount is " + inr(amt) + ".",
            "Under the IRDAI 2024 policyholder protection framework, the claim had to be settled within " + rule + ", that is by " + fmt(due) + ".",
            pending ? "As of today the claim has not been paid." : "The claim was paid only on " + fmt(end) + "."
          ],
          ask: "Please pay interest of " + inr(interest) + " at Bank Rate plus 2% (" + (rate + 2) + "% a year) for " + interestDays + " days from " + (mat ? "the due date" : "the date of intimation") + (pending ? ", along with the claim amount, continuing until payment" : "") + "."
        };
        return res;
      }
    },

    /* 6 ---------------------------------------------------------------- */
    {
      id: "mf-redemption",
      sector: "Investments",
      sector_te: "పెట్టుబడులు",
      title: "Mutual fund redemption or dividend paid late",
      title_te: "మ్యూచువల్ ఫండ్ రిడెంప్షన్ / డివిడెండ్ ఆలస్యం",
      blurb: "15% a year interest for the days of delay",
      blurb_te: "ఆలస్యమైన రోజులకు సంవత్సరానికి 15% వడ్డీ",
      regulator: "SEBI",
      source: {
        name: "SEBI circular SEBI/HO/IMD/IMD-I DOF2/P/CIR/2022/161, 25 Nov 2022; SEBI Master Circular for Mutual Funds, 27 Jun 2024 (paras 11.4 and 14.2)",
        url: "https://www.sebi.gov.in/legal/circulars/nov-2022/timelines-for-transfer-of-dividend-and-redemption-proceeds-to-unitholders_65455.html"
      },
      escalate: ESC.sebi,
      fields: [
        { id: "kind", type: "select", label: "What was late?", label_te: "ఏది ఆలస్యమైంది?", options: [
          { value: "red", label: "Redemption (selling units) — 3 working days", label_te: "రిడెంప్షన్ — 3 పని దినాలు" },
          { value: "red_os", label: "Redemption from a scheme with 80%+ overseas investments — 5 working days", label_te: "80%+ విదేశీ పెట్టుబడుల పథకం — 5 పని దినాలు" },
          { value: "div", label: "Dividend (IDCW) payout — 7 working days from record date", label_te: "డివిడెండ్ — రికార్డ్ తేదీ నుండి 7 పని దినాలు" }
        ] },
        { id: "start", type: "date", label: "Redemption date (or dividend record date)", label_te: "రిడెంప్షన్ తేదీ (లేదా డివిడెండ్ రికార్డ్ తేదీ)", required: true },
        { id: "amount", type: "number", label: "Amount due (₹)", label_te: "రావలసిన మొత్తం (₹)", required: true },
        { id: "paid", type: "date", label: "Date the money reached your bank (blank if still pending)", label_te: "డబ్బు బ్యాంకుకు చేరిన తేదీ (ఇంకా రాకపోతే ఖాళీగా)" },
        { id: "hol", type: "text", label: "Market holidays in between, other than weekends (YYYY-MM-DD, optional)", label_te: "మధ్యలో మార్కెట్ సెలవులు (ఐచ్ఛికం)" }
      ],
      compute: function (v) {
        var start = D(v.start);
        var amt = num(v.amount);
        if (!start) return { error: "Enter the redemption or record date." };
        if (!(amt > 0)) return { error: "Enter the amount due." };
        var wd = v.kind === "red_os" ? 5 : v.kind === "div" ? 7 : 3;
        var due = addWorkingDays(start, wd, "market", parseHolidays(v.hol));
        var pending = !D(v.paid);
        var end = pending ? today() : D(v.paid);
        var late = Math.max(0, diffDays(due, end));
        var interest = round2(amt * 0.15 * late / 365);
        var res = {
          amount: interest, lateDays: late, due: due, pending: pending,
          lines: [
            "Deadline (" + wd + " working days): " + fmt(due),
            (pending ? "Still pending as of " : "Received on ") + fmt(end),
            "Days late: " + late,
            inr(amt) + " × 15% × " + late + "/365 = " + inr(interest)
          ],
          notes: [
            "Working days skip Saturdays and Sundays; add market holidays in the box above.",
            "AMFI publishes a list of exceptional situations (for example a bank lien or a tax order) that allow extra days; if one applies to you, the deadline moves.",
            "SEBI replaced its 1996 Mutual Fund Regulations with new 2026 Regulations from 1 April 2026; the Master Circular timelines used here are the ones fund houses still publish."
          ]
        };
        if (pending) res.notes.unshift("Still pending: interest keeps growing every day.");
        res.letter = {
          subject: "Interest for delayed " + (v.kind === "div" ? "dividend payout" : "redemption proceeds") + " — SEBI circular of 25 Nov 2022",
          facts: [
            (v.kind === "div" ? "The dividend record date was " : "I redeemed my units on ") + fmt(start) + ". The amount due is " + inr(amt) + ".",
            "Under the SEBI circular dated 25 November 2022, the money had to reach me within " + wd + " working days, that is by " + fmt(due) + ".",
            pending ? "As of today it has not been received." : "It reached my bank only on " + fmt(end) + "."
          ],
          ask: "Please pay interest of " + inr(interest) + " at 15% a year for " + late + " days of delay" + (pending ? ", along with the amount due, continuing until payment" : "") + "."
        };
        return res;
      }
    },

    /* 7 ---------------------------------------------------------------- */
    {
      id: "ipo-unblock",
      sector: "Investments",
      sector_te: "పెట్టుబడులు",
      title: "IPO money still blocked after allotment",
      title_te: "IPO తర్వాత డబ్బు ఇంకా బ్లాక్‌లో ఉంది",
      blurb: "₹100 a day or 15% a year, whichever is higher",
      blurb_te: "రోజుకు ₹100 లేదా సంవత్సరానికి 15% — ఏది ఎక్కువైతే అది",
      regulator: "SEBI",
      source: {
        name: "SEBI circular SEBI/HO/CFD/TPD1/CIR/P/2023/140, 9 Aug 2023 (T+3 listing; compensation from T+3), read with SEBI circular of 16 Mar 2021 (Annexures V–VI)",
        url: "https://www.sebi.gov.in/legal/circulars/aug-2023/reduction-of-timeline-for-listing-of-shares-in-public-issue-from-existing-t-6-days-to-t-3-days_75122.html"
      },
      escalate: ESC.sebi,
      fields: [
        { id: "close", type: "date", label: "Issue closing date (T)", label_te: "ఇష్యూ ముగిసిన తేదీ (T)", required: true },
        { id: "amount", type: "number", label: "Amount still blocked (₹)", label_te: "ఇంకా బ్లాక్‌లో ఉన్న మొత్తం (₹)", required: true },
        { id: "unblocked", type: "date", label: "Date the money was unblocked (blank if still blocked)", label_te: "అన్‌బ్లాక్ అయిన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" },
        { id: "hol", type: "text", label: "Market holidays in between, other than weekends (YYYY-MM-DD, optional)", label_te: "మధ్యలో మార్కెట్ సెలవులు (ఐచ్ఛికం)" }
      ],
      compute: function (v) {
        var close = D(v.close);
        var amt = num(v.amount);
        if (!close) return { error: "Enter the issue closing date." };
        if (!(amt > 0)) return { error: "Enter the blocked amount." };
        var due = addWorkingDays(close, 2, "market", parseHolidays(v.hol)); // unblocking by T+2
        var pending = !D(v.unblocked);
        var end = pending ? today() : D(v.unblocked);
        var late = Math.max(0, diffDays(due, end));
        var perDay = Math.max(100, amt * 0.15 / 365);
        var total = round2(perDay * late);
        var res = {
          amount: total, lateDays: late, due: due, pending: pending,
          lines: [
            "Unblocking deadline (T+2 working days): " + fmt(due),
            (pending ? "Still blocked as of " : "Unblocked on ") + fmt(end),
            "Per day: the higher of ₹100 and 15% a year on " + inr(amt) + " = " + inr(perDay) + (perDay > 100 ? "" : " (the ₹100 floor applies)"),
            "Days late: " + late + " × " + inr(perDay) + " = " + inr(total)
          ],
          notes: [
            "The self-certified syndicate bank compensates first; if your complaint is not resolved, the issue's lead manager also pays for each further day.",
            "Raise the complaint with the bank first — the clock for the lead manager's share starts from your complaint."
          ]
        };
        if (pending) res.notes.unshift("Still blocked: compensation keeps growing every day.");
        res.letter = {
          subject: "Compensation for delay in unblocking IPO application money — SEBI circular of 9 Aug 2023",
          facts: [
            "I applied in a public issue that closed on " + fmt(close) + ". The amount of " + inr(amt) + " was blocked in my account.",
            "Under SEBI's T+3 framework, unblocking had to be completed by T+2, that is " + fmt(due) + ", with compensation computed from T+3.",
            pending ? "As of today the amount is still blocked." : "The amount was unblocked only on " + fmt(end) + "."
          ],
          ask: "Please pay compensation of " + inr(total) + " (the higher of ₹100 a day or 15% a year, for " + late + " days" + (pending ? ", continuing until unblocking" : "") + ")."
        };
        return res;
      }
    },

    /* 8 ---------------------------------------------------------------- */
    {
      id: "flight",
      sector: "Air travel",
      sector_te: "విమాన ప్రయాణం",
      title: "Flight cancelled, overbooked or downgraded",
      title_te: "విమానం రద్దు, బోర్డింగ్ నిరాకరణ లేదా డౌన్‌గ్రేడ్",
      blurb: "Up to ₹20,000, or a share of your fare",
      blurb_te: "₹20,000 వరకు, లేదా టికెట్‌లో కొంత భాగం",
      regulator: "DGCA",
      source: {
        name: "DGCA Civil Aviation Requirements, Section 3, Series M, Part IV — Facilities to be provided to passengers by airlines due to denied boarding, cancellation of flights and delays in flights (paras 3.2–3.4)",
        url: "https://pib.gov.in/PressReleasePage.aspx?PRID=1885978"
      },
      escalate: ESC.dgca,
      fields: [
        { id: "scen", type: "select", label: "What happened?", label_te: "ఏమి జరిగింది?", options: [
          { value: "cancel", label: "Flight cancelled with less than 24 hours' notice (or none)", label_te: "24 గంటల కంటే తక్కువ ముందు (లేదా చెప్పకుండా) విమానం రద్దు" },
          { value: "connect", label: "Missed a connecting flight on the same ticket because of a cancellation", label_te: "రద్దు వల్ల అదే టికెట్‌పై కనెక్టింగ్ విమానం తప్పింది" },
          { value: "denied", label: "Denied boarding against my will (overbooking)", label_te: "నా ఇష్టానికి వ్యతిరేకంగా బోర్డింగ్ నిరాకరించారు" },
          { value: "down", label: "Downgraded to a lower class", label_te: "తక్కువ తరగతికి మార్చారు (డౌన్‌గ్రేడ్)" },
          { value: "delay", label: "Flight delayed", label_te: "విమానం ఆలస్యం" }
        ] },
        { id: "fare", showIf: function (v) { return v.scen !== "delay"; }, type: "number", label: "One-way basic fare + airline fuel charge (₹) — for downgrade, the full ticket cost including taxes", label_te: "ఒక వైపు బేసిక్ ఛార్జీ + ఇంధన ఛార్జీ (₹)", required: true },
        { id: "block", showIf: function (v) { return v.scen === "cancel" || v.scen === "connect"; }, type: "select", label: "Scheduled flying (block) time — cancellations", label_te: "షెడ్యూల్ ప్రయాణ సమయం — రద్దు కోసం", options: [
          { value: "1", label: "Up to 1 hour", label_te: "1 గంట వరకు" },
          { value: "2", label: "More than 1 hour, up to 2 hours", label_te: "1–2 గంటలు" },
          { value: "3", label: "More than 2 hours", label_te: "2 గంటలకు పైగా" }
        ] },
        { id: "alt", showIf: function (v) { return v.scen === "denied"; }, type: "select", label: "Alternate flight offered — denied boarding", label_te: "ఇచ్చిన ప్రత్యామ్నాయ విమానం — బోర్డింగ్ నిరాకరణ కోసం", options: [
          { value: "1h", label: "Departing within 1 hour of the original time", label_te: "అసలు సమయం నుండి 1 గంటలోపు" },
          { value: "24h", label: "Departing within 24 hours", label_te: "24 గంటలలోపు" },
          { value: "more", label: "Departing more than 24 hours later", label_te: "24 గంటల తర్వాత" },
          { value: "none", label: "I did not take an alternate flight", label_te: "ప్రత్యామ్నాయ విమానం తీసుకోలేదు" }
        ] },
        { id: "sector", showIf: function (v) { return v.scen === "down"; }, type: "select", label: "Route — downgrade", label_te: "మార్గం — డౌన్‌గ్రేడ్ కోసం", options: [
          { value: "dom", label: "Domestic", label_te: "దేశీయ" },
          { value: "i1500", label: "International, up to 1,500 km", label_te: "అంతర్జాతీయ, 1,500 కి.మీ. వరకు" },
          { value: "i3500", label: "International, 1,500–3,500 km", label_te: "అంతర్జాతీయ, 1,500–3,500 కి.మీ." },
          { value: "ilong", label: "International, more than 3,500 km", label_te: "అంతర్జాతీయ, 3,500 కి.మీ. పైగా" }
        ] },
        { id: "fm", showIf: function (v) { return v.scen === "cancel" || v.scen === "connect"; }, type: "check", label: "The airline cites weather, ATC, strike or another event beyond its control (force majeure)", label_te: "వాతావరణం, ATC, సమ్మె వంటి అనివార్య కారణం చెబుతోంది" }
      ],
      compute: function (v) {
        var fare = num(v.fare);
        var s = v.scen || "cancel";
        if (s === "delay") {
          return {
            amount: 0, info: true,
            lines: ["A delay alone carries no fixed cash compensation under the DGCA rules."],
            notes: [
              "Meals and refreshments are due once the delay reaches 2 hours (block time up to 2.5 h), 3 hours (2.5–5 h) or 4 hours (longer flights).",
              "If a domestic delay is more than 6 hours (announced more than 24 hours ahead), the airline must offer an alternate flight within 6 hours or a full refund.",
              "A delay over 24 hours, or over 6 hours for departures between 20:00 and 03:00, brings hotel accommodation with transfers.",
              "You can still claim for actual loss through a consumer complaint."
            ]
          };
        }
        if (!(fare > 0)) return { error: "Enter the fare." };
        var amount = 0, lines = [], notes = [];
        if (s === "cancel" || s === "connect") {
          if (v.fm) {
            return { amount: 0, info: true, lines: ["For a force majeure cancellation the CAR exempts the airline from cash compensation."], notes: ["You are still entitled to a full refund or an alternate flight. Ask the airline for proof of the force majeure event."] };
          }
          var cap = v.block === "1" ? 5000 : v.block === "2" ? 7500 : 10000;
          amount = Math.min(cap, fare);
          lines = [
            "Cap for this block time: " + inr(cap),
            "Your one-way basic fare + fuel charge: " + inr(fare),
            "Compensation is the lower of the two: " + inr(amount) + ", in addition to a full refund"
          ];
          notes = [
            "Cash compensation applies when the airline did not inform you at least 24 hours before departure, or you missed a connection on the same ticket.",
            "If you were told between two weeks and 24 hours before departure, the airline owes an alternate flight or a refund, but no cash compensation.",
            "No compensation is due where the airline had no phone number or email for you."
          ];
        } else if (s === "denied") {
          if (v.alt === "1h") { amount = 0; lines = ["No compensation: the alternate flight departs within 1 hour of the original time."]; }
          else if (v.alt === "24h") { amount = Math.min(10000, 2 * fare); lines = ["200% of " + inr(fare) + " = " + inr(2 * fare) + ", capped at ₹10,000", "Compensation: " + inr(amount)]; }
          else { amount = Math.min(20000, 4 * fare); lines = ["400% of " + inr(fare) + " = " + inr(4 * fare) + ", capped at ₹20,000", "Compensation: " + inr(amount) + (v.alt === "none" ? ", plus a full refund" : "")]; }
          notes = ["Applies when you held a confirmed ticket and reported on time. The airline must first ask for volunteers.", "If denied boarding made you miss a connection and reach your final destination 3 or more hours late, the first airline compensates."];
        } else if (s === "down") {
          var pct = v.sector === "i1500" ? 30 : v.sector === "i3500" ? 50 : 75;
          amount = round2(fare * pct / 100);
          lines = ["Refund: " + pct + "% of " + inr(fare) + " = " + inr(amount)];
          notes = ["For a downgrade the refund is a share of the ticket cost including taxes; the airline must also refund the class difference where applicable."];
        }
        var res = { amount: amount, lines: lines, notes: notes };
        res.letter = {
          subject: "Compensation under DGCA CAR Section 3, Series M, Part IV",
          facts: [
            ({ cancel: "My flight was cancelled without the required notice.", connect: "I missed a connecting flight on the same ticket because of a cancellation.", denied: "I was denied boarding against my will despite a confirmed ticket and reporting on time.", down: "I was downgraded to a lower class than the one booked." })[s],
            "The applicable fare base is " + inr(fare) + "."
          ],
          ask: "Under DGCA CAR Section 3, Series M, Part IV, please pay " + inr(amount) + " within 30 days, in addition to the refund or alternate travel due."
        };
        return res;
      }
    },

    /* 9 ---------------------------------------------------------------- */
    {
      id: "rera-possession",
      sector: "Housing",
      sector_te: "గృహ నిర్మాణం",
      title: "Flat or plot possession delayed by the builder",
      title_te: "బిల్డర్ ఫ్లాట్ / ప్లాట్ స్వాధీనం ఆలస్యం",
      blurb: "Monthly interest on everything you paid",
      blurb_te: "చెల్లించిన మొత్తంపై నెలవారీ వడ్డీ",
      regulator: "RERA",
      source: {
        name: "Real Estate (Regulation and Development) Act, 2016, Section 18(1) — interest for every month of delay at the rate prescribed in your State's RERA Rules (Maharashtra Rule 18: SBI's highest MCLR + 2%)",
        url: "https://www.indiacode.nic.in/bitstream/123456789/19012/1/reraact.pdf"
      },
      escalate: ESC.rera,
      fields: [
        { id: "paid", type: "number", label: "Total amount you have paid the builder (₹)", label_te: "బిల్డర్‌కు మొత్తం చెల్లించినది (₹)", required: true },
        { id: "promised", type: "date", label: "Possession date in your agreement (add any agreed grace period)", label_te: "ఒప్పందంలోని స్వాధీన తేదీ (గ్రేస్ పీరియడ్‌తో సహా)", required: true },
        { id: "got", type: "date", label: "Date possession was offered with an occupancy certificate (blank if still waiting)", label_te: "OC తో స్వాధీనం ఇచ్చిన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" },
        { id: "state", type: "select", label: "State", options: Object.keys(RERA_STATES).map(function (k) { return { value: k, label: RERA_STATES[k].name + (RERA_STATES[k].add == null ? "" : " — SBI highest MCLR + " + RERA_STATES[k].add + "%") }; }) },
        { id: "mclr", showIf: function (v) { return RERA_STATES[v.state || "MH"].add != null; }, type: "number", label: "SBI's highest MCLR % (about 9% during 2026 — check SBI's interest-rates page for your date)", required: true },
        { id: "rate", showIf: function (v) { return RERA_STATES[v.state || "MH"].add == null; }, type: "number", label: "Interest rate % a year under your State's RERA Rules", label_te: "మీ రాష్ట్ర RERA నియమాల వడ్డీ రేటు % (సంవత్సరానికి)", required: true }
      ],
      compute: function (v) {
        var paid = num(v.paid), prom = D(v.promised);
        var st = RERA_STATES[v.state || "MH"];
        var rate = st.add == null ? num(v.rate) : num(v.mclr) + st.add;
        if (!(paid > 0)) return { error: "Enter the amount you have paid." };
        if (!prom) return { error: "Enter the possession date in your agreement." };
        if (!(rate > 0)) return { error: st.add == null ? "Enter the interest rate set by your State's RERA Rules." : "Enter SBI's highest MCLR." };
        var pending = !D(v.got);
        var end = pending ? today() : D(v.got);
        var late = Math.max(0, diffDays(prom, end));
        var interest = round2(paid * rate / 100 * late / 365);
        var months = Math.round(late / 30.4375 * 10) / 10;
        var res = {
          amount: interest, lateDays: late, due: prom, pending: pending,
          lines: [
            "Rate" + (st.add == null ? "" : " for " + st.name + ": SBI highest MCLR " + num(v.mclr) + "% + " + st.add + "%") + " = " + rate + "% a year",
            "Promised possession: " + fmt(prom),
            (pending ? "Still waiting as of " : "Possession offered on ") + fmt(end),
            "Delay: " + late + " days (about " + months + " months)",
            inr(paid) + " × " + rate + "% × " + late + "/365 = " + inr(interest) + " (about " + inr(interest / Math.max(months, 1)) + " a month)"
          ],
          notes: [
            "This is the interest if you stay in the project. If you withdraw instead, the builder must refund everything with interest at the same rate.",
            "Each State fixes its own rate; many use SBI's highest MCLR + 2%. Check your State's RERA Rules and the payment dates — interest strictly runs on each payment from the promised date.",
            "Compensation for other losses is decided separately by the RERA adjudicating officer."
          ]
        };
        if (pending) res.notes.unshift("Still waiting: interest grows every month.");
        res.letter = {
          subject: "Interest for delay in possession — Section 18(1), RERA Act 2016",
          facts: [
            "My agreement promised possession by " + fmt(prom) + ". I have paid " + inr(paid) + ".",
            pending ? "As of today possession has not been offered with an occupancy certificate." : "Possession was offered only on " + fmt(end) + "."
          ],
          ask: "Under Section 18(1) of the RERA Act, please pay interest of " + inr(interest) + " at " + rate + "% a year for " + late + " days of delay" + (pending ? ", and continue paying monthly interest until possession" : "") + "."
        };
        return res;
      }
    },


    /* 9b --------------------------------------------------------------- */
    {
      id: "income-tax-refund",
      sector: "Taxes",
      sector_te: "పన్నులు",
      title: "Income tax refund paid without full interest",
      title_te: "ఆదాయపు పన్ను రీఫండ్‌పై పూర్తి వడ్డీ రాలేదు",
      blurb: "0.5% for every month or part of a month",
      blurb_te: "ప్రతి నెలకు లేదా నెలలో భాగానికి 0.5%",
      regulator: "Income Tax",
      source: {
        name: "Income-tax Act, 1961, Section 244A (income up to FY 2025-26); Income-tax Act, 2025, Section 437 (tax year 2026-27 onward) — interest on refunds at 0.5% a month or part of a month",
        url: "https://www.incometaxindia.gov.in/w/section-437-6"
      },
      escalate: ESC.tax,
      fields: [
        { id: "fy", type: "select", label: "Financial year of the income", label_te: "ఆదాయ ఆర్థిక సంవత్సరం", options: [
          { value: "2025", label: "2025-26", label_te: "2025-26" },
          { value: "2024", label: "2024-25", label_te: "2024-25" },
          { value: "2023", label: "2023-24", label_te: "2023-24" },
          { value: "2026", label: "2026-27", label_te: "2026-27" }
        ] },
        { id: "refund", type: "number", label: "Refund amount (₹, from TDS or advance tax)", label_te: "రీఫండ్ మొత్తం (₹)", required: true },
        { id: "late", type: "check", label: "I filed the return after the due date", label_te: "గడువు తర్వాత రిటర్న్ దాఖలు చేశాను" },
        { id: "filed", showIf: function (v) { return !!v.late; }, type: "date", label: "Date the return was filed", label_te: "రిటర్న్ దాఖలు చేసిన తేదీ" },
        { id: "got", type: "date", label: "Date the refund was granted (blank if still pending)", label_te: "రీఫండ్ మంజూరైన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" },
        { id: "paid_int", type: "number", label: "Interest already included in the refund (₹, optional)", label_te: "రీఫండ్‌లో ఇప్పటికే ఇచ్చిన వడ్డీ (₹, ఐచ్ఛికం)" }
      ],
      compute: function (v) {
        var amt = num(v.refund);
        if (!(amt > 0)) return { error: "Enter the refund amount." };
        var fyEnd = +(v.fy || "2025") + 1;
        var start = v.late ? D(v.filed) : D(fyEnd + "-04-01");
        if (!start) return { error: "Enter the date the return was filed." };
        var pending = !D(v.got);
        var end = pending ? today() : D(v.got);
        var months = monthsOrPart(start, end);
        var due = round2(amt * 0.005 * months);
        var paid = num(v.paid_int); if (!(paid > 0)) paid = 0;
        var gap = round2(Math.max(0, due - paid));
        var lines = [
          "Interest runs from " + fmt(start) + (v.late ? " (date of filing, as the return was late)" : " (1 April after the financial year)") + " to " + fmt(end),
          months + " month(s) or part × 0.5% × " + inr(amt) + " = " + inr(due)
        ];
        if (paid > 0) lines.push("Already paid: " + inr(paid) + " · Short by: " + inr(gap));
        var res = {
          amount: paid > 0 ? gap : due, pending: pending, lines: lines,
          notes: [
            "The department adds this interest on its own; use this check to confirm the amount in your refund intimation.",
            "No interest is due if the refund is less than 10% of the tax finally determined. Refunds of self-assessment tax earn interest from the date of filing or payment, whichever is later.",
            "Any period of delay caused by you (for example a late response to a notice) is excluded."
          ]
        };
        if (pending) res.notes.unshift("Still pending: another 0.5% is added each month.");
        res.letter = {
          subject: "Short payment of interest on income tax refund for FY " + v.fy + "-" + String(fyEnd).slice(2),
          facts: [
            "A refund of " + inr(amt) + " is due to me for FY " + v.fy + "-" + String(fyEnd).slice(2) + ".",
            "Interest at 0.5% for every month or part of a month from " + fmt(start) + " to " + fmt(end) + " works out to " + inr(due) + " for " + months + " months." + (paid > 0 ? " Only " + inr(paid) + " has been allowed." : "")
          ],
          ask: "Please allow the balance interest of " + inr(paid > 0 ? gap : due) + " under the interest-on-refund provision of the Income-tax Act."
        };
        return res;
      }
    },

    /* 9c --------------------------------------------------------------- */
    {
      id: "gst-refund",
      sector: "Taxes",
      sector_te: "పన్నులు",
      title: "GST refund paid after 60 days",
      title_te: "60 రోజుల తర్వాత GST రీఫండ్",
      blurb: "6% a year (9% after an appeal order)",
      blurb_te: "సంవత్సరానికి 6% (అప్పీల్ ఆదేశం తర్వాత 9%)",
      regulator: "GST",
      source: {
        name: "Central Goods and Services Tax Act, 2017, Section 56, with Notification 13/2017–Central Tax (rates 6% and 9%)",
        url: "https://future.indiankanoon.org/doc/39491391"
      },
      escalate: ESC.gst,
      fields: [
        { id: "amount", type: "number", label: "Refund amount (₹)", label_te: "రీఫండ్ మొత్తం (₹)", required: true },
        { id: "applied", type: "date", label: "Date the complete refund application was received", label_te: "పూర్తి రీఫండ్ దరఖాస్తు అందిన తేదీ", required: true },
        { id: "got", type: "date", label: "Date the refund was credited (blank if still pending)", label_te: "రీఫండ్ జమ అయిన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" },
        { id: "appeal", type: "check", label: "The refund follows an order of an appellate authority, tribunal or court (9%)", label_te: "అప్పీల్ / ట్రిబ్యునల్ / కోర్టు ఆదేశం ప్రకారం రీఫండ్ (9%)" }
      ],
      compute: function (v) {
        var amt = num(v.amount), app = D(v.applied);
        if (!(amt > 0)) return { error: "Enter the refund amount." };
        if (!app) return { error: "Enter the application date." };
        var due = addDays(app, 60);
        var pending = !D(v.got);
        var end = pending ? today() : D(v.got);
        var late = Math.max(0, diffDays(due, end));
        var rate = v.appeal ? 9 : 6;
        var interest = round2(amt * rate / 100 * late / 365);
        var res = {
          amount: interest, lateDays: late, due: due, pending: pending,
          lines: ["Refund due within 60 days: " + fmt(due), (pending ? "Still pending as of " : "Credited on ") + fmt(end), inr(amt) + " × " + rate + "% × " + late + "/365 = " + inr(interest)],
          notes: [
            "Interest runs from the day after the 60 days end until the refund is credited.",
            "The 9% rate applies where the refund arises from an order of an appellate authority, tribunal or court that has become final, counted from 60 days after the follow-up application."
          ]
        };
        if (pending) res.notes.unshift("Still pending: interest keeps growing every day.");
        res.letter = {
          subject: "Interest on delayed GST refund — Section 56, CGST Act 2017",
          facts: ["Our complete refund application for " + inr(amt) + " was received on " + fmt(app) + ".", "Under Section 56 of the CGST Act, the refund was due by " + fmt(due) + ".", pending ? "As of today it has not been credited." : "It was credited only on " + fmt(end) + "."],
          ask: "Please sanction interest of " + inr(interest) + " at " + rate + "% a year for " + late + " days of delay" + (pending ? ", along with the refund, continuing until payment" : "") + "."
        };
        return res;
      }
    },

    /* 9d --------------------------------------------------------------- */
    {
      id: "epf-claim",
      sector: "Employment",
      sector_te: "ఉద్యోగం",
      title: "PF (EPF) claim not settled in 20 days",
      title_te: "PF క్లెయిమ్ 20 రోజుల్లో పరిష్కరించలేదు",
      blurb: "12% a year penal interest on the claim",
      blurb_te: "క్లెయిమ్‌పై సంవత్సరానికి 12% జరిమానా వడ్డీ",
      regulator: "EPFO",
      source: {
        name: "Employees' Provident Funds Scheme, 1952, para 72(7) (20 days; penal interest 12% a year); carried into the EPF Scheme, 2026 notified 29 Jun 2026",
        url: "https://future.indiankanoon.org/doc/22174902"
      },
      escalate: ESC.epfo,
      fields: [
        { id: "amount", type: "number", label: "Claim amount (₹)", label_te: "క్లెయిమ్ మొత్తం (₹)", required: true },
        { id: "filed", type: "date", label: "Date the complete claim reached EPFO", label_te: "పూర్తి క్లెయిమ్ EPFO కి అందిన తేదీ", required: true },
        { id: "got", type: "date", label: "Date the money reached your bank (blank if still pending)", label_te: "డబ్బు బ్యాంకుకు చేరిన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" }
      ],
      compute: function (v) {
        var amt = num(v.amount), filed = D(v.filed);
        if (!(amt > 0)) return { error: "Enter the claim amount." };
        if (!filed) return { error: "Enter the date the claim reached EPFO." };
        var due = addDays(filed, 20);
        var pending = !D(v.got);
        var end = pending ? today() : D(v.got);
        var late = Math.max(0, diffDays(due, end));
        var interest = round2(amt * 0.12 * late / 365);
        var res = {
          amount: interest, lateDays: late, due: due, pending: pending,
          lines: ["Deadline (20 days): " + fmt(due), (pending ? "Still pending as of " : "Received on ") + fmt(end), inr(amt) + " × 12% × " + late + "/365 = " + inr(interest)],
          notes: [
            "The scheme charges this penal interest for delay without sufficient cause and recovers it from the salary of the officer responsible.",
            "Payment to the member is not automatic: ask for it in your grievance. Consumer Commissions have also ordered EPFO to pay interest for delays beyond 20 days."
          ]
        };
        if (pending) res.notes.unshift("Still pending: interest keeps growing every day.");
        res.letter = {
          subject: "Penal interest for delay in settling PF claim — EPF Scheme para 72(7)",
          facts: ["My complete PF claim for " + inr(amt) + " reached EPFO on " + fmt(filed) + ".", "Under para 72(7) of the EPF Scheme, it had to be settled within 20 days, that is by " + fmt(due) + ".", pending ? "As of today it has not been settled." : "It was settled only on " + fmt(end) + "."],
          ask: "Please pay penal interest of " + inr(interest) + " at 12% a year for " + late + " days of delay" + (pending ? ", along with the claim amount" : "") + "."
        };
        return res;
      }
    },

    /* 9e --------------------------------------------------------------- */
    {
      id: "electricity",
      sector: "Electricity",
      sector_te: "విద్యుత్",
      title: "Power cut, meter or new connection not fixed in time",
      title_te: "విద్యుత్ అంతరాయం, మీటర్ లేదా కొత్త కనెక్షన్ ఆలస్యం",
      blurb: "Fixed compensation in Telangana, Andhra Pradesh and Maharashtra",
      blurb_te: "తెలంగాణ, ఆంధ్రప్రదేశ్, మహారాష్ట్రలో నిర్ణీత పరిహారం",
      regulator: "State ERC",
      source: { name: POWER_BY.TG.reg, url: POWER_BY.TG.url },
      escalate: ESC.power,
      fields: [
        { id: "state", type: "select", label: "State", options: Object.keys(POWER_BY).map(function (k) { return { value: k, label: POWER_BY[k].name }; }) },
        { id: "ev", type: "select", label: "What happened?", label_te: "ఏమి జరిగింది?", options: POWER_OPTS },
        { id: "area", type: "select", label: "Area", label_te: "ప్రాంతం", options: [
          { value: "u", label: "City or town", label_te: "నగరం / పట్టణం" },
          { value: "r", label: "Rural", label_te: "గ్రామీణ" }
        ] },
        { id: "many", showIf: function (v) { var e = POWER_BY[v.state || "TG"].rows[v.ev || "fuse"]; return !!(e && e.many != null); }, type: "check", label: "The problem affected many consumers, not just me", label_te: "సమస్య నాకే కాదు, చాలా మందిని ప్రభావితం చేసింది" },
        { id: "hours", showIf: function (v) { return POWER_INPUT[v.ev || "fuse"] === "h"; }, type: "number", label: "Hours taken to restore supply (from your complaint)", label_te: "సరఫరా పునరుద్ధరణకు పట్టిన గంటలు (ఫిర్యాదు నుండి)" },
        { id: "from", showIf: function (v) { return POWER_INPUT[v.ev || "fuse"] === "d"; }, type: "date", label: "Date of complaint, application or payment (when the clock starts)", label_te: "ఫిర్యాదు / దరఖాస్తు / చెల్లింపు తేదీ" },
        { id: "to", showIf: function (v) { return POWER_INPUT[v.ev || "fuse"] === "d"; }, type: "date", label: "Date it was done (blank if still pending)", label_te: "పని పూర్తైన తేదీ (ఇంకా కాకపోతే ఖాళీగా)" }
      ],
      compute: function (v) {
        var tbl = POWER_BY[v.state || "TG"], key = v.ev || "fuse";
        var e = tbl.rows[key], label = POWER_LABELS[key][0];
        var src = { name: tbl.reg, url: tbl.url };
        if (!e) return { amount: 0, info: true, source: src, lines: ["Our " + tbl.name + " table has no fixed compensation for this event yet."], notes: ["You can still complain to the DISCOM and its Consumer Grievance Redressal Forum.", "States covered so far: Telangana, Andhra Pradesh and Maharashtra. More are being added."] };
        var rural = v.area === "r";
        var limit = rural ? e.r : e.u;
        var rate = v.many && e.many != null ? e.many : e.single;
        var res;
        if (POWER_INPUT[key] === "h") {
          var h = num(v.hours);
          if (!(h > 0)) return { error: "Enter the hours taken to restore supply." };
          var owed = 0, how;
          if (e.kind === "perhour") { var over = Math.max(0, Math.ceil(h - limit)); owed = Math.min(e.cap, over * rate); how = over ? over + " hour(s) late × " + inr(rate) + " = " + inr(over * rate) + " (maximum " + inr(e.cap) + ")" : "within the standard"; }
          else { owed = h > limit ? rate : 0; how = owed ? "standard missed: " + inr(rate) + " per case" + (v.many && e.many != null ? " for each affected consumer" : "") : "within the standard"; }
          res = { amount: owed, lines: ["Standard: within " + limit + " hours (" + (rural ? "rural" : "city or town") + ")", "Took " + h + " hours — " + how], notes: [] };
        } else {
          var from = D(v.from);
          if (!from) return { error: "Enter the date the clock starts." };
          var due = addDays(from, limit);
          var pending = !D(v.to);
          var end = pending ? today() : D(v.to);
          var late = Math.max(0, diffDays(due, end));
          var units = e.kind === "perweek" ? Math.ceil(late / 7) : late;
          res = { amount: units * rate, lateDays: late, due: due, pending: pending,
            lines: ["Standard: within " + limit + " days", (pending ? "Still pending as of " : "Done on ") + fmt(end), e.kind === "perweek" ? "Late by " + late + " days = " + units + " week(s) or part × " + inr(rate) + " = " + inr(units * rate) : "Days late: " + late + " × " + inr(rate) + " = " + inr(late * rate)],
            notes: [] };
          if (pending) res.notes.push("Still pending: the amount keeps growing.");
        }
        res.source = src;
        res.notes.push("Claim it in writing: the DISCOM gets a hearing before compensation is fixed, and it is then adjusted in your electricity bill. Keep the complaint number and time as proof.");
        if (tbl.note) res.notes.push(tbl.note);
        res.letter = {
          subject: "Compensation under the Standards of Performance — " + label,
          facts: ["Event: " + label + " (" + (rural ? "rural" : "city or town") + " area, " + tbl.name + ").", "The guaranteed standard under " + tbl.reg + " is " + limit + (POWER_INPUT[key] === "h" ? " hours." : " days.")],
          ask: "Please adjust compensation of " + inr(res.amount) + " in my next electricity bill."
        };
        return res;
      }
    },

    /* 9f --------------------------------------------------------------- */
    {
      id: "gratuity",
      sector: "Employment",
      sector_te: "ఉద్యోగం",
      title: "Gratuity not paid within 30 days of leaving",
      blurb: "10% a year simple interest from the day it fell due",
      regulator: "Labour law",
      source: {
        name: "Code on Social Security, 2020, Section 56 (in force 21 Nov 2025), continuing Section 7(3) and 7(3A) of the Payment of Gratuity Act, 1972; interest rate notified at 10% a year",
        url: "https://future.indiankanoon.org/doc/41876628/"
      },
      escalate: ESC.labour,
      fields: [
        { id: "amount", type: "number", label: "Gratuity amount (₹)", required: true },
        { id: "payable", type: "date", label: "Date the gratuity became payable (usually your last working day)", required: true },
        { id: "paid", type: "date", label: "Date it was paid (blank if still unpaid)" }
      ],
      compute: function (v) {
        var amt = num(v.amount), pay = D(v.payable);
        if (!(amt > 0)) return { error: "Enter the gratuity amount." };
        if (!pay) return { error: "Enter the date the gratuity became payable." };
        var due = addDays(pay, 30);
        var pending = !D(v.paid);
        var end = pending ? today() : D(v.paid);
        if (end <= due) return { amount: 0, due: due, pending: pending, lines: ["Deadline (30 days): " + fmt(due), (pending ? "Today is " : "Paid on ") + fmt(end) + " — within the deadline."], notes: ["No interest is due yet."] };
        var d = diffDays(pay, end);
        var interest = round2(amt * 0.10 * d / 365);
        var res = { amount: interest, lateDays: diffDays(due, end), due: due, pending: pending,
          lines: ["Deadline (30 days): " + fmt(due), (pending ? "Still unpaid as of " : "Paid on ") + fmt(end), "Once late, interest runs from the date it became payable: " + d + " days", inr(amt) + " × 10% × " + d + "/365 = " + inr(interest)],
          notes: ["The interest is mandatory and does not depend on your applying for gratuity.", "No interest is due if the delay was your fault and the employer got written permission from the controlling authority.", "10% is the long-standing notified rate; check for any fresh notification under the Code on Social Security."] };
        if (pending) res.notes.unshift("Still unpaid: interest keeps growing every day.");
        res.letter = { subject: "Interest on delayed payment of gratuity", facts: ["My gratuity of " + inr(amt) + " became payable on " + fmt(pay) + ".", "The law requires payment within 30 days, that is by " + fmt(due) + ".", pending ? "As of today it has not been paid." : "It was paid only on " + fmt(end) + "."], ask: "Please pay simple interest of " + inr(interest) + " at 10% a year for " + d + " days" + (pending ? ", along with the gratuity, continuing until payment" : "") + "." };
        return res;
      }
    },

    /* 9g --------------------------------------------------------------- */
    {
      id: "pension-delay",
      sector: "Employment",
      sector_te: "ఉద్యోగం",
      title: "Government pension or arrears credited late by the bank",
      blurb: "8% a year, paid automatically by the bank",
      regulator: "RBI",
      source: {
        name: "RBI Master Circular — Disbursement of Government Pension by Agency Banks, 1 Apr 2025 (RBI/2025-26/05), para 18",
        url: "https://rbi.org.in/Scripts/NotificationUser.aspx?Id=12811&Mode=0"
      },
      escalate: ESC.pension,
      fields: [
        { id: "amount", type: "number", label: "Pension or arrears amount delayed (₹)", required: true },
        { id: "due", type: "date", label: "Date it was due", required: true },
        { id: "paid", type: "date", label: "Date it was credited (blank if still pending)" }
      ],
      compute: function (v) {
        var amt = num(v.amount), due = D(v.due);
        if (!(amt > 0)) return { error: "Enter the amount delayed." };
        if (!due) return { error: "Enter the date it was due." };
        var pending = !D(v.paid);
        var end = pending ? today() : D(v.paid);
        var late = Math.max(0, diffDays(due, end));
        var interest = round2(amt * 0.08 * late / 365);
        var res = { amount: interest, lateDays: late, due: due, pending: pending,
          lines: [(pending ? "Still pending as of " : "Credited on ") + fmt(end), inr(amt) + " × 8% × " + late + "/365 = " + inr(interest)],
          notes: ["Applies to government pensions paid through agency banks. The bank must credit this compensation on its own, without a claim from the pensioner."] };
        if (pending) res.notes.unshift("Still pending: compensation keeps growing every day.");
        res.letter = { subject: "Compensation for delayed credit of pension — RBI Master Circular, para 18", facts: ["Pension / arrears of " + inr(amt) + " fell due on " + fmt(due) + ".", pending ? "As of today it has not been credited." : "It was credited only on " + fmt(end) + "."], ask: "Please credit compensation of " + inr(interest) + " at the fixed rate of 8% a year for " + late + " days of delay." };
        return res;
      }
    },

    /* 9h --------------------------------------------------------------- */
    {
      id: "dividend",
      sector: "Investments",
      sector_te: "పెట్టుబడులు",
      title: "Company dividend not paid within 30 days",
      blurb: "18% a year simple interest",
      regulator: "Companies Act",
      source: { name: "Companies Act, 2013, Section 127 — dividend to be paid within 30 days of declaration; simple interest at 18% a year during the default", url: "https://www.incometaxindia.gov.in/w/section-127-81" },
      escalate: ESC.company,
      fields: [
        { id: "amount", type: "number", label: "Dividend due to you (₹)", required: true },
        { id: "declared", type: "date", label: "Date the dividend was declared", required: true },
        { id: "paid", type: "date", label: "Date it was paid (blank if still unpaid)" }
      ],
      compute: function (v) {
        var amt = num(v.amount), dec = D(v.declared);
        if (!(amt > 0)) return { error: "Enter the dividend amount." };
        if (!dec) return { error: "Enter the declaration date." };
        var due = addDays(dec, 30);
        var pending = !D(v.paid);
        var end = pending ? today() : D(v.paid);
        var late = Math.max(0, diffDays(due, end));
        var interest = round2(amt * 0.18 * late / 365);
        var res = { amount: interest, lateDays: late, due: due, pending: pending,
          lines: ["Deadline (30 days from declaration): " + fmt(due), (pending ? "Still unpaid as of " : "Paid on ") + fmt(end), inr(amt) + " × 18% × " + late + "/365 = " + inr(interest)],
          notes: ["No interest is due where payment was blocked by law, by your own instructions, by a dispute over who is entitled, or where the dividend was lawfully adjusted against money you owe the company.", "Check first that your bank details with the depository or registrar are correct."] };
        if (pending) res.notes.unshift("Still unpaid: interest keeps growing every day.");
        res.letter = { subject: "Interest on unpaid dividend — Section 127, Companies Act 2013", facts: ["A dividend of " + inr(amt) + " was declared on " + fmt(dec) + " and was payable to me by " + fmt(due) + ".", pending ? "As of today it has not been paid." : "It was paid only on " + fmt(end) + "."], ask: "Please pay simple interest of " + inr(interest) + " at 18% a year for " + late + " days" + (pending ? ", along with the dividend" : "") + "." };
        return res;
      }
    },

    /* 9i --------------------------------------------------------------- */
    {
      id: "baggage",
      sector: "Air travel",
      sector_te: "విమాన ప్రయాణం",
      title: "Checked baggage lost, damaged or delayed",
      blurb: "Up to ₹20,000 domestic; up to 1,519 SDR international",
      regulator: "Carriage by Air Act",
      source: { name: "Carriage by Air Act, 1972 (Montreal Convention limits, 1,519 SDR for baggage since 28 Dec 2024) and the Government's notification applying it to domestic flights (₹20,000 per passenger)", url: "https://www.indiacode.nic.in/bitstream/123456789/1658/1/AA1972-69.pdf" },
      escalate: ESC.dgca,
      fields: [
        { id: "route", type: "select", label: "Flight", options: [{ value: "dom", label: "Domestic" }, { value: "intl", label: "International" }] },
        { id: "loss", type: "number", label: "Value of your loss, with bills where possible (₹)", required: true },
        { id: "sdr", showIf: function (v) { return v.route === "intl"; }, type: "number", label: "Rupees per SDR today (see the RBI or IMF website; roughly ₹113–120 in 2026)", required: true }
      ],
      compute: function (v) {
        var loss = num(v.loss);
        if (!(loss > 0)) return { error: "Enter the value of your loss." };
        var cap;
        if (v.route === "intl") { var sdr = num(v.sdr); if (!(sdr > 0)) return { error: "Enter the rupee value of one SDR." }; cap = round2(1519 * sdr); }
        else cap = 20000;
        var owed = Math.min(loss, cap);
        return { amount: owed,
          lines: ["Airline's liability limit: " + (v.route === "intl" ? "1,519 SDR × " + inr(num(v.sdr)) + " = " : "") + inr(cap) + " per passenger", "Your loss: " + inr(loss) + " → claim " + inr(owed)],
          notes: ["This is a ceiling for proven loss, not a fixed payout. Fill in a Property Irregularity Report (PIR) at the airport before you leave the baggage hall.", "Complain in writing within 7 days for damaged baggage and within 21 days of receiving delayed baggage.", "The limit does not apply if you declared a higher value at check-in and paid the extra charge."],
          letter: { subject: "Claim for lost / damaged / delayed checked baggage — Carriage by Air Act 1972", facts: ["My checked baggage was lost, damaged or delayed on a " + (v.route === "intl" ? "international" : "domestic") + " flight. PIR reference: [number].", "My loss is " + inr(loss) + " (bills enclosed)."], ask: "Please pay " + inr(owed) + " within 30 days." } };
      }
    },

    /* 10 --------------------------------------------------------------- */
    {
      id: "msme-payment",
      sector: "Small business",
      sector_te: "చిన్న వ్యాపారం",
      title: "Buyer paid your MSME invoice late",
      title_te: "MSME ఇన్వాయిస్ కొనుగోలుదారు ఆలస్యంగా చెల్లించారు",
      blurb: "3 × Bank Rate, compounded monthly",
      blurb_te: "బ్యాంక్ రేట్‌కు 3 రెట్లు, నెలవారీ చక్రవడ్డీ",
      regulator: "MSMED Act",
      source: {
        name: "Micro, Small and Medium Enterprises Development Act, 2006, Sections 15–16 (micro and small enterprises registered on Udyam)",
        url: "https://www.dcmsme.gov.in/publications/LegalFramework.pdf"
      },
      escalate: ESC.msme,
      fields: [
        { id: "amount", type: "number", label: "Invoice amount (₹)", label_te: "ఇన్వాయిస్ మొత్తం (₹)", required: true },
        { id: "accepted", type: "date", label: "Date the buyer accepted the goods or services", label_te: "కొనుగోలుదారు వస్తువులు/సేవలు అంగీకరించిన తేదీ", required: true },
        { id: "terms", type: "number", label: "Credit period agreed in writing, in days (blank if none)", label_te: "రాతపూర్వకంగా అంగీకరించిన గడువు రోజులు (లేకపోతే ఖాళీగా)" },
        { id: "paid", type: "date", label: "Date payment was received (blank if still unpaid)", label_te: "చెల్లింపు అందిన తేదీ (ఇంకా రాకపోతే ఖాళీగా)" },
        { id: "rate", type: "number", label: "RBI Bank Rate % (6.25 since 4 Dec 2026 — change if your period differs)", label_te: "RBI బ్యాంక్ రేట్ %", default: String(CURRENT_BANK_RATE) }
      ],
      compute: function (v) {
        var amt = num(v.amount), acc = D(v.accepted);
        if (!(amt > 0)) return { error: "Enter the invoice amount." };
        if (!acc) return { error: "Enter the acceptance date." };
        var terms = num(v.terms);
        var period = isFinite(terms) && terms > 0 ? Math.min(terms, 45) : 15;
        var due = addDays(acc, period);
        var rate = num(v.rate); if (!isFinite(rate)) rate = CURRENT_BANK_RATE;
        var pending = !D(v.paid);
        var end = pending ? today() : D(v.paid);
        var late = Math.max(0, diffDays(due, end));
        var annual = 3 * rate;
        var monthsLate = late / (365 / 12);
        var interest = round2(amt * (Math.pow(1 + annual / 100 / 12, monthsLate) - 1));
        var res = {
          amount: interest, lateDays: late, due: due, pending: pending,
          lines: [
            "Payment due (" + period + " days from acceptance" + (isFinite(terms) && terms > 45 ? "; agreed terms above 45 days are capped at 45" : isFinite(terms) && terms > 0 ? "" : "; no written agreement, so 15 days") + "): " + fmt(due),
            (pending ? "Still unpaid as of " : "Paid on ") + fmt(end),
            "Rate: 3 × Bank Rate " + rate + "% = " + annual + "% a year, compounded monthly",
            "Delay: " + late + " days (" + (Math.round(monthsLate * 100) / 100) + " months)",
            "Interest: " + inr(interest)
          ],
          notes: [
            "Applies to micro and small enterprises registered on Udyam that supply goods or services to a buyer.",
            "The interest is fixed by law and cannot be reduced by any contract term. The buyer cannot deduct it as a business expense for income tax.",
            "The Bank Rate changes with RBI decisions; for long delays the Council may apply the rate for each period."
          ]
        };
        if (pending) res.notes.unshift("Still unpaid: interest compounds every month.");
        res.letter = {
          subject: "Interest on delayed payment — Sections 15 and 16, MSMED Act 2006",
          facts: [
            "You accepted our goods or services on " + fmt(acc) + " against our invoice of " + inr(amt) + ".",
            "Under Section 15 of the MSMED Act, payment was due by " + fmt(due) + ".",
            pending ? "As of today the invoice remains unpaid." : "Payment was received only on " + fmt(end) + "."
          ],
          ask: "Under Section 16 of the MSMED Act, please pay interest of " + inr(interest) + " at three times the RBI Bank Rate, compounded monthly" + (pending ? ", along with the invoice amount, continuing until payment" : "") + ", within 7 days."
        };
        return res;
      }
    },

    /* 11 --------------------------------------------------------------- */
    {
      id: "telecom-outage",
      sector: "Telecom",
      sector_te: "టెలికాం",
      title: "Mobile network down for more than 24 hours",
      title_te: "మొబైల్ నెట్‌వర్క్ 24 గంటలకు పైగా పని చేయలేదు",
      blurb: "Bill rebate (postpaid) or extra validity (prepaid)",
      blurb_te: "బిల్లు తగ్గింపు (పోస్ట్‌పెయిడ్) లేదా అదనపు వ్యాలిడిటీ (ప్రీపెయిడ్)",
      regulator: "TRAI",
      source: {
        name: "TRAI Standards of Quality of Service of Access and Broadband Service Regulations, 2024, as amended by the Amendment Regulations, 2026 (13 of 2026) — wider outage definition from 1 Jan 2027",
        url: "https://www.trai.gov.in/sites/default/files/2026-12/Regulation_01122026.pdf"
      },
      escalate: ESC.trai,
      fields: [
        { id: "plan", type: "select", label: "Your connection", label_te: "మీ కనెక్షన్", options: [
          { value: "post", label: "Postpaid", label_te: "పోస్ట్‌పెయిడ్" },
          { value: "pre", label: "Prepaid", label_te: "ప్రీపెయిడ్" }
        ] },
        { id: "days", type: "number", label: "Outage days (count each calendar day with more than 12 hours of outage as one day)", label_te: "అంతరాయ రోజులు (12 గంటలకు మించిన ప్రతి రోజు = 1 రోజు)", required: true },
        { id: "rent", showIf: function (v) { return v.plan === "post"; }, type: "number", label: "Postpaid: monthly plan rent (₹)", label_te: "పోస్ట్‌పెయిడ్: నెలవారీ అద్దె (₹)" },
        { id: "cycle", showIf: function (v) { return v.plan === "post"; }, type: "number", label: "Postpaid: days in the billing cycle", label_te: "పోస్ట్‌పెయిడ్: బిల్లింగ్ సైకిల్ రోజులు", default: "30" }
      ],
      compute: function (v) {
        var days = Math.floor(num(v.days));
        if (!(days > 0)) return { error: "Enter the number of outage days." };
        var notes = [
          "Applies to a significant network outage lasting more than 24 hours in your district; an outage of more than 12 hours in a calendar day counts as one full day.",
          "The rebate or extension must be given within one week of the outage being fixed. Outages from natural calamities are excluded."
        ];
        if (v.plan === "pre") {
          return {
            amount: 0, unitDays: days, info: false,
            lines: ["Your active plan's validity must be extended by " + days + " day" + (days > 1 ? "s" : "") + "."],
            notes: notes,
            letter: {
              subject: "Validity extension for network outage — TRAI QoS Regulations",
              facts: ["Mobile service in my district was down for " + days + " day(s) in a significant network outage lasting more than 24 hours."],
              ask: "Under the TRAI Quality of Service Regulations, please extend my prepaid plan's validity by " + days + " day(s)."
            }
          };
        }
        var rent = num(v.rent), cycle = num(v.cycle) || 30;
        if (!(rent > 0)) return { error: "Enter your monthly plan rent." };
        var reb = round2(rent * Math.min(days, cycle) / cycle);
        return {
          amount: reb,
          lines: ["Rebate: " + inr(rent) + " × " + days + "/" + cycle + " days = " + inr(reb) + ", in your next bill"],
          notes: notes,
          letter: {
            subject: "Rent rebate for network outage — TRAI QoS Regulations",
            facts: ["Mobile service in my district was down for " + days + " day(s) in a significant network outage lasting more than 24 hours. My plan rent is " + inr(rent) + " for a " + cycle + "-day cycle."],
            ask: "Under the TRAI Quality of Service Regulations, please give a proportional rent rebate of " + inr(reb) + " in my next bill."
          }
        };
      }
    }
  ];

  /* ---------------- complaint letter ---------------- */
  function buildLetter(rule, result) {
    if (!result || !result.letter) return "";
    var L = result.letter;
    var out = [];
    out.push("To,");
    out.push("The Grievance Redressal Officer,");
    out.push("[Name of bank / insurer / company]");
    out.push("[Address or email]");
    out.push("");
    out.push("Date: " + fmt(today()));
    out.push("");
    out.push("Subject: " + L.subject);
    out.push("Reference: [Account / policy / folio / PNR / invoice number]");
    out.push("");
    out.push("Sir / Madam,");
    out.push("");
    L.facts.forEach(function (f, i) { out.push((i + 1) + ". " + f); });
    out.push((L.facts.length + 1) + ". " + L.ask);
    out.push("");
    out.push("The rule I rely on: " + (result.source || rule.source).name + ".");
    out.push("");
    out.push("If this is not resolved within the time allowed, I will escalate the complaint to the regulator.");
    out.push("");
    out.push("Yours faithfully,");
    out.push("[Your name]");
    out.push("[Phone / email]");
    return out.join("\n");
  }

  /* ---------------- second stage: when to escalate, and the letter ---------------- */
  function escalationDate(rule, sent) {
    var d = D(sent);
    return d ? addDays(d, rule.escalate.wait || 30) : null;
  }
  function buildEscalation(rule, result, sent) {
    if (!result || !result.letter || !D(sent)) return "";
    var L = result.letter, s = D(sent), n = Math.max(0, diffDays(s, today()));
    var out = ["To,", rule.escalate.to || "The Regulator / Ombudsman", "", "Date: " + fmt(today()), "",
      "Subject: Complaint against [name of bank / insurer / company] — " + L.subject, "",
      "Sir / Madam,", "",
      "1. On " + fmt(s) + " I sent a written complaint to the grievance officer of the above company (reference: [complaint number]). " + n + " days have passed and it has not been resolved to my satisfaction."];
    L.facts.forEach(function (f, i) { out.push((i + 2) + ". " + f); });
    out.push((L.facts.length + 2) + ". Relief sought: " + L.ask.replace(/^Please /, "that the company be directed to ").replace(/^Under /, "under "));
    out.push("", "The rule I rely on: " + (result.source || rule.source).name + ".", "",
      "Enclosed: copy of my complaint, proof of sending, the company's reply (if any) and supporting documents.", "",
      "Yours faithfully,", "[Your name]", "[Address, phone and email]");
    return out.join("\n");
  }
  function buildICS(rule, sent) {
    var d = escalationDate(rule, sent);
    if (!d) return "";
    var ymd = iso(d).replace(/-/g, ""), next = iso(addDays(d, 1)).replace(/-/g, "");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Compensify//EN", "BEGIN:VEVENT",
      "UID:" + rule.id + "-" + ymd + "@compensify", "DTSTAMP:" + iso(today()).replace(/-/g, "") + "T000000Z",
      "DTSTART;VALUE=DATE:" + ymd, "DTEND;VALUE=DATE:" + next,
      "SUMMARY:Compensify: escalate complaint — " + rule.title.replace(/[,;]/g, " "),
      "DESCRIPTION:If your complaint is still unresolved\\, escalate to: " + (rule.escalate.to || "").replace(/[,;]/g, " "),
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  }

  var API = {
    RULES: RULES,
    RULEBOOK_VERIFIED: RULEBOOK_VERIFIED,
    CURRENT_BANK_RATE: CURRENT_BANK_RATE,
    buildLetter: buildLetter,
    buildEscalation: buildEscalation,
    escalationDate: escalationDate,
    buildICS: buildICS,
    _util: { monthsOrPart: monthsOrPart, D: D, iso: iso, fmt: fmt, addDays: addDays, diffDays: diffDays, addWorkingDays: addWorkingDays, parseHolidays: parseHolidays, inr: inr, today: today }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.Compensify = API;
})(this);
