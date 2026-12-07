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
    atm:        { label: "ATM or micro-ATM: account debited, cash not dispensed", tat: 5 },
    upi_p2p:    { label: "UPI transfer: account debited, receiver not credited", tat: 1 },
    upi_merch:  { label: "UPI payment to a shop or website: debited, no confirmation", tat: 5 },
    imps:       { label: "IMPS transfer: account debited, receiver not credited", tat: 1 },
    card_card:  { label: "Card-to-card transfer: debited, receiver not credited", tat: 1 },
    card_pos:   { label: "Card at a shop (PoS), including cash at PoS: debited, no confirmation", tat: 5 },
    aeps:       { label: "AEPS (Aadhaar) payment: debited, no confirmation to merchant", tat: 5 },
    nach:       { label: "NACH (auto-debit / ECS): delay in credit or reversal", tat: 1 },
    ppi_onus:   { label: "Wallet (PPI) on-us payment: debited, not completed", tat: 1 }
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
    fuse: ["Fuse-off call not attended"],
    line: ["Overhead line or cable breakdown not repaired"],
    ug: ["Underground cable breakdown not repaired"],
    dt: ["Distribution transformer failure not replaced"],
    sched: ["Scheduled outage longer than 12 hours"],
    recon: ["Supply not reconnected after I paid the dues"],
    volt: ["Voltage problem not fixed (no network expansion needed)"],
    meter: ["Faulty meter (slow, fast or stuck) not inspected"],
    conn: ["New connection not released (from existing network)"],
    title: ["Change of name (title transfer) not done"],
    shift: ["Meter or service line not shifted"]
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
        title: { kind: "days", u: 7, r: 7, single: 200 }, shift: { kind: "days", u: 7, r: 7, single: 200 }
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
      } },
    DL: { name: "Delhi", reg: "DERC (Supply Code and Performance Standards) Regulations, 2017, as amended (Fourth Amendment)",
      url: "https://www.derc.gov.in/sites/default/files/4th-Amendment-SOP.pdf",
      note: "Delhi pays ₹50 per hour for the first two hours of delay and ₹100 per hour after that, with no upper limit stated. If the interruption recurs, compensation runs from the first default.",
      rows: {
        fuse: { kind: "perhour2", u: 3, r: 3, single: 50, after: 100 }
      } },
    KL: { name: "Kerala", reg: "KSERC (Standards of Performance of Distribution Licensees) Regulations, 2015, as amended in 2026",
      url: "https://www.onmanorama.com/news/kerala/2026/03/11/kerala-power-compensation-kseb.html",
      note: "Kerala figures come from a March 2026 press report of the amendment; we could not read the notified text or its start date. Compensation is credited automatically as a rebate in your next bill. Difficult-terrain areas get longer limits (fuse 8 h, line 12 h, transformer 36 h).",
      rows: {
        fuse: { kind: "hours", u: 4, r: 6, single: 100 }, line: { kind: "hours", u: 6, r: 8, single: 100 },
        dt: { kind: "hours", u: 18, r: 24, single: 100 }
      } }
  };
  var POWER_OPTS = Object.keys(POWER_LABELS).map(function (k) { return { value: k, label: POWER_LABELS[k][0] }; });

  var RULES = [
    /* 1 ---------------------------------------------------------------- */
    {
      id: "failed-payment",
      sector: "Banking & payments",
      title: "Failed ATM, UPI, IMPS, card or AEPS transaction",
      blurb: "₹100 for every day the reversal is late",
      regulator: "RBI",
      source: {
        name: "RBI circular DPSS.CO.PD No.629/02.01.014/2019-20, 20 Sep 2019 — Harmonisation of TAT and customer compensation for failed transactions (Annex)",
        url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11693&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "ptype", type: "select", label: "What happened?", options: Object.keys(PAYMENT_TYPES).map(function (k) { return { value: k, label: PAYMENT_TYPES[k].label }; }) },
        { id: "txn", type: "date", label: "Transaction date", required: true },
        { id: "fixed", type: "date", label: "Date the money was reversed or credited (leave blank if still pending)" },
        { id: "amount", type: "number", label: "Transaction amount (₹, for your letter)" }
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
      title: "Property documents not returned after loan closure",
      blurb: "₹5,000 for every day beyond 30 days",
      regulator: "RBI",
      source: {
        name: "RBI circular RBI/2023-24/60, 13 Sep 2023 — Release of movable / immovable property documents (para 6); carried into RBI's Responsible Business Conduct Directions, 2025",
        url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12535&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "repaid", type: "date", label: "Date the loan was fully repaid or settled", required: true },
        { id: "released", type: "date", label: "Date documents were released (blank if still pending)" },
        { id: "lost", type: "check", label: "The lender says the documents were lost or damaged" }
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
      title: "Credit card not closed on request",
      blurb: "₹500 for every day beyond 7 working days",
      regulator: "RBI",
      source: {
        name: "RBI Master Direction — Credit Card and Debit Card – Issuance and Conduct Directions, 2022, para 8(a) (as amended 7 Mar 2024); carried into RBI's 2025 card directions",
        url: "https://rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=12620"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "req", type: "date", label: "Date you asked for closure (all dues cleared)", required: true },
        { id: "closed", type: "date", label: "Date the card was actually closed (blank if still open)" },
        { id: "hol", type: "text", label: "Bank holidays in between, other than Sundays and 2nd/4th Saturdays (dates as YYYY-MM-DD, optional)" }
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
      title: "Wrong entry in CIBIL or credit report not corrected",
      blurb: "₹100 for every day beyond 30 days",
      regulator: "RBI",
      source: {
        name: "RBI circular RBI/2023-24/72, 26 Oct 2023 — Framework for compensation to customers for delayed updation / rectification of credit information",
        url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "filed", type: "date", label: "Date you first filed the complaint with the lender or credit bureau", required: true },
        { id: "resolved", type: "date", label: "Date it was resolved (blank if still pending)" }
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
      title: "Bank slow to settle a deceased family member's account or locker",
      blurb: "Bank Rate + 4% interest, or ₹5,000 a day for lockers",
      regulator: "RBI",
      source: {
        name: "RBI (Settlement of Claims in respect of Deceased Customers of Banks) Directions, 2025, 26 Sep 2025 (paras 31–34); banks to implement by 31 Mar 2026",
        url: "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12901&Mode=0"
      },
      escalate: ESC.rbi,
      fields: [
        { id: "kind", type: "select", label: "What is the claim for?", options: [
          { value: "dep", label: "Deposit accounts (savings, current, FD)" },
          { value: "locker", label: "Safe deposit locker or articles in safe custody" }
        ] },
        { id: "docs", type: "date", label: "Date the bank received all the required documents", required: true },
        { id: "done", type: "date", label: "Deposits: date the money was paid · Locker: date the bank fixed the inventory date (blank if still pending)" },
        { id: "amount", showIf: function (v) { return v.kind !== "locker"; }, type: "number", label: "Claim amount (₹)" },
        { id: "rate", showIf: function (v) { return v.kind !== "locker"; }, type: "number", label: "RBI Bank Rate % (6.25 since 4 Dec 2026 — change if your period differs)", default: String(CURRENT_BANK_RATE) }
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
      title: "Insurance claim paid late",
      blurb: "Interest at Bank Rate + 2% from the date you told the insurer",
      regulator: "IRDAI",
      source: {
        name: "IRDAI (Protection of Policyholders' Interests, Operations and Allied Matters of Insurers) Regulations, 2024; Master Circular on Protection of Policyholders' Interests, 5 Sep 2024 (IRDAI/PP&GR/CIR/MISC/117/9/2024); Master Circular on Health Insurance Business, 29 May 2024",
        url: "https://irdai.gov.in/web/guest/document-detail?documentId=5625747"
      },
      escalate: ESC.irdai,
      fields: [
        { id: "kind", type: "select", label: "Type of claim", options: [
          { value: "health", label: "Health insurance — reimbursement claim" },
          { value: "life", label: "Life insurance — death claim, no investigation" },
          { value: "life_inv", label: "Life insurance — death claim with investigation" },
          { value: "general", label: "General insurance (motor, home, etc.) — after survey report" },
          { value: "maturity", label: "Life insurance — maturity, survival benefit or annuity not paid on the due date" },
          { value: "cashless", label: "Health — hospital discharge held up waiting for cashless approval" }
        ] },
        { id: "amount", showIf: function (v) { return v.kind !== "cashless"; }, type: "number", label: "Claim amount paid (₹)", required: true },
        { id: "intimation", showIf: function (v) { return v.kind !== "cashless" && v.kind !== "maturity"; }, type: "date", label: "Date you first told the insurer about the claim (intimation)", required: true },
        { id: "clock", showIf: function (v) { return v.kind === "health" || v.kind === "general" || v.kind === "maturity"; }, type: "date", label: "Health: date of the last document submitted · General: date of the survey report · Maturity: the due date" },
        { id: "paid", showIf: function (v) { return v.kind !== "cashless"; }, type: "date", label: "Date the claim money reached you (blank if still unpaid)" },
        { id: "short", showIf: function (v) { return v.kind === "health"; }, type: "check", label: "Health: use the 15-day clock from claim submission (5 Sep 2024 circular) instead of 30 days from the last document" },
        { id: "rate", type: "number", label: "RBI Bank Rate % (6.25 since 4 Dec 2026 — change if your period differs)", default: String(CURRENT_BANK_RATE) }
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
      title: "Mutual fund redemption or dividend paid late",
      blurb: "15% a year interest for the days of delay",
      regulator: "SEBI",
      source: {
        name: "SEBI circular SEBI/HO/IMD/IMD-I DOF2/P/CIR/2022/161, 25 Nov 2022; SEBI Master Circular for Mutual Funds, 27 Jun 2024 (paras 11.4 and 14.2)",
        url: "https://www.sebi.gov.in/legal/circulars/nov-2022/timelines-for-transfer-of-dividend-and-redemption-proceeds-to-unitholders_65455.html"
      },
      escalate: ESC.sebi,
      fields: [
        { id: "kind", type: "select", label: "What was late?", options: [
          { value: "red", label: "Redemption (selling units) — 3 working days" },
          { value: "red_os", label: "Redemption from a scheme with 80%+ overseas investments — 5 working days" },
          { value: "div", label: "Dividend (IDCW) payout — 7 working days from record date" }
        ] },
        { id: "start", type: "date", label: "Redemption date (or dividend record date)", required: true },
        { id: "amount", type: "number", label: "Amount due (₹)", required: true },
        { id: "paid", type: "date", label: "Date the money reached your bank (blank if still pending)" },
        { id: "hol", type: "text", label: "Market holidays in between, other than weekends (YYYY-MM-DD, optional)" }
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
      title: "IPO money still blocked after allotment",
      blurb: "₹100 a day or 15% a year, whichever is higher",
      regulator: "SEBI",
      source: {
        name: "SEBI circular SEBI/HO/CFD/TPD1/CIR/P/2023/140, 9 Aug 2023 (T+3 listing; compensation from T+3), read with SEBI circular of 16 Mar 2021 (Annexures V–VI)",
        url: "https://www.sebi.gov.in/legal/circulars/aug-2023/reduction-of-timeline-for-listing-of-shares-in-public-issue-from-existing-t-6-days-to-t-3-days_75122.html"
      },
      escalate: ESC.sebi,
      fields: [
        { id: "close", type: "date", label: "Issue closing date (T)", required: true },
        { id: "amount", type: "number", label: "Amount still blocked (₹)", required: true },
        { id: "unblocked", type: "date", label: "Date the money was unblocked (blank if still blocked)" },
        { id: "hol", type: "text", label: "Market holidays in between, other than weekends (YYYY-MM-DD, optional)" }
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
      title: "Flight cancelled, overbooked or downgraded",
      blurb: "Up to ₹20,000, or a share of your fare",
      regulator: "DGCA",
      source: {
        name: "DGCA Civil Aviation Requirements, Section 3, Series M, Part IV — Facilities to be provided to passengers by airlines due to denied boarding, cancellation of flights and delays in flights (paras 3.2–3.4)",
        url: "https://pib.gov.in/PressReleasePage.aspx?PRID=1885978"
      },
      escalate: ESC.dgca,
      fields: [
        { id: "scen", type: "select", label: "What happened?", options: [
          { value: "cancel", label: "Flight cancelled with less than 24 hours' notice (or none)" },
          { value: "connect", label: "Missed a connecting flight on the same ticket because of a cancellation" },
          { value: "denied", label: "Denied boarding against my will (overbooking)" },
          { value: "down", label: "Downgraded to a lower class" },
          { value: "delay", label: "Flight delayed" }
        ] },
        { id: "fare", showIf: function (v) { return v.scen !== "delay"; }, type: "number", label: "One-way basic fare + airline fuel charge (₹) — for downgrade, the full ticket cost including taxes", required: true },
        { id: "block", showIf: function (v) { return v.scen === "cancel" || v.scen === "connect"; }, type: "select", label: "Scheduled flying (block) time — cancellations", options: [
          { value: "1", label: "Up to 1 hour" },
          { value: "2", label: "More than 1 hour, up to 2 hours" },
          { value: "3", label: "More than 2 hours" }
        ] },
        { id: "alt", showIf: function (v) { return v.scen === "denied"; }, type: "select", label: "Alternate flight offered — denied boarding", options: [
          { value: "1h", label: "Departing within 1 hour of the original time" },
          { value: "24h", label: "Departing within 24 hours" },
          { value: "more", label: "Departing more than 24 hours later" },
          { value: "none", label: "I did not take an alternate flight" }
        ] },
        { id: "sector", showIf: function (v) { return v.scen === "down"; }, type: "select", label: "Route — downgrade", options: [
          { value: "dom", label: "Domestic" },
          { value: "i1500", label: "International, up to 1,500 km" },
          { value: "i3500", label: "International, 1,500–3,500 km" },
          { value: "ilong", label: "International, more than 3,500 km" }
        ] },
        { id: "fm", showIf: function (v) { return v.scen === "cancel" || v.scen === "connect"; }, type: "check", label: "The airline cites weather, ATC, strike or another event beyond its control (force majeure)" }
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
      title: "Flat or plot possession delayed by the builder",
      blurb: "Monthly interest on everything you paid",
      regulator: "RERA",
      source: {
        name: "Real Estate (Regulation and Development) Act, 2016, Section 18(1) — interest for every month of delay at the rate prescribed in your State's RERA Rules (Maharashtra Rule 18: SBI's highest MCLR + 2%)",
        url: "https://www.indiacode.nic.in/bitstream/123456789/19012/1/reraact.pdf"
      },
      escalate: ESC.rera,
      fields: [
        { id: "paid", type: "number", label: "Total amount you have paid the builder (₹)", required: true },
        { id: "promised", type: "date", label: "Possession date in your agreement (add any agreed grace period)", required: true },
        { id: "got", type: "date", label: "Date possession was offered with an occupancy certificate (blank if still waiting)" },
        { id: "state", type: "select", label: "State", options: Object.keys(RERA_STATES).map(function (k) { return { value: k, label: RERA_STATES[k].name + (RERA_STATES[k].add == null ? "" : " — SBI highest MCLR + " + RERA_STATES[k].add + "%") }; }) },
        { id: "mclr", showIf: function (v) { return RERA_STATES[v.state || "MH"].add != null; }, type: "number", label: "SBI's highest MCLR % (about 9% during 2026 — check SBI's interest-rates page for your date)", required: true },
        { id: "rate", showIf: function (v) { return RERA_STATES[v.state || "MH"].add == null; }, type: "number", label: "Interest rate % a year under your State's RERA Rules", required: true }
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
      title: "Income tax refund paid without full interest",
      blurb: "0.5% for every month or part of a month",
      regulator: "Income Tax",
      source: {
        name: "Income-tax Act, 1961, Section 244A (income up to FY 2025-26); Income-tax Act, 2025, Section 437 (tax year 2026-27 onward) — interest on refunds at 0.5% a month or part of a month",
        url: "https://www.incometaxindia.gov.in/w/section-437-6"
      },
      escalate: ESC.tax,
      fields: [
        { id: "fy", type: "select", label: "Financial year of the income", options: [
          { value: "2025", label: "2025-26" },
          { value: "2024", label: "2024-25" },
          { value: "2023", label: "2023-24" },
          { value: "2026", label: "2026-27" }
        ] },
        { id: "refund", type: "number", label: "Refund amount (₹, from TDS or advance tax)", required: true },
        { id: "late", type: "check", label: "I filed the return after the due date" },
        { id: "filed", showIf: function (v) { return !!v.late; }, type: "date", label: "Date the return was filed" },
        { id: "got", type: "date", label: "Date the refund was granted (blank if still pending)" },
        { id: "paid_int", type: "number", label: "Interest already included in the refund (₹, optional)" }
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
      title: "GST refund paid after 60 days",
      blurb: "6% a year (9% after an appeal order)",
      regulator: "GST",
      source: {
        name: "Central Goods and Services Tax Act, 2017, Section 56, with Notification 13/2017–Central Tax (rates 6% and 9%)",
        url: "https://future.indiankanoon.org/doc/39491391"
      },
      escalate: ESC.gst,
      fields: [
        { id: "amount", type: "number", label: "Refund amount (₹)", required: true },
        { id: "applied", type: "date", label: "Date the complete refund application was received", required: true },
        { id: "got", type: "date", label: "Date the refund was credited (blank if still pending)" },
        { id: "appeal", type: "check", label: "The refund follows an order of an appellate authority, tribunal or court (9%)" }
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
      title: "PF (EPF) claim not settled in 20 days",
      blurb: "12% a year penal interest on the claim",
      regulator: "EPFO",
      source: {
        name: "Employees' Provident Funds Scheme, 1952, para 72(7) (20 days; penal interest 12% a year); carried into the EPF Scheme, 2026 notified 29 Jun 2026",
        url: "https://future.indiankanoon.org/doc/22174902"
      },
      escalate: ESC.epfo,
      fields: [
        { id: "amount", type: "number", label: "Claim amount (₹)", required: true },
        { id: "filed", type: "date", label: "Date the complete claim reached EPFO", required: true },
        { id: "got", type: "date", label: "Date the money reached your bank (blank if still pending)" }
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
      title: "Power cut, meter or new connection not fixed in time",
      blurb: "Fixed compensation in Telangana, Andhra Pradesh, Maharashtra, Delhi and Kerala",
      regulator: "State ERC",
      source: { name: POWER_BY.TG.reg, url: POWER_BY.TG.url },
      escalate: ESC.power,
      fields: [
        { id: "state", type: "select", label: "State", options: Object.keys(POWER_BY).map(function (k) { return { value: k, label: POWER_BY[k].name }; }) },
        { id: "ev", type: "select", label: "What happened?", options: POWER_OPTS },
        { id: "area", type: "select", label: "Area", options: [
          { value: "u", label: "City or town" },
          { value: "r", label: "Rural" }
        ] },
        { id: "many", showIf: function (v) { var e = POWER_BY[v.state || "TG"].rows[v.ev || "fuse"]; return !!(e && e.many != null); }, type: "check", label: "The problem affected many consumers, not just me" },
        { id: "hours", showIf: function (v) { return POWER_INPUT[v.ev || "fuse"] === "h"; }, type: "number", label: "Hours taken to restore supply (from your complaint)" },
        { id: "from", showIf: function (v) { return POWER_INPUT[v.ev || "fuse"] === "d"; }, type: "date", label: "Date of complaint, application or payment (when the clock starts)" },
        { id: "to", showIf: function (v) { return POWER_INPUT[v.ev || "fuse"] === "d"; }, type: "date", label: "Date it was done (blank if still pending)" }
      ],
      compute: function (v) {
        var tbl = POWER_BY[v.state || "TG"], key = v.ev || "fuse";
        var e = tbl.rows[key], label = POWER_LABELS[key][0];
        var src = { name: tbl.reg, url: tbl.url };
        if (!e) return { amount: 0, info: true, source: src, lines: ["Our " + tbl.name + " table has no fixed compensation for this event yet."], notes: ["You can still complain to the DISCOM and its Consumer Grievance Redressal Forum.", "States covered so far: Telangana, Andhra Pradesh, Maharashtra, Delhi and Kerala. More are being added."] };
        var rural = v.area === "r";
        var limit = rural ? e.r : e.u;
        var rate = v.many && e.many != null ? e.many : e.single;
        var res;
        if (POWER_INPUT[key] === "h") {
          var h = num(v.hours);
          if (!(h > 0)) return { error: "Enter the hours taken to restore supply." };
          var owed = 0, how;
          if (e.kind === "perhour2") { var ov = Math.max(0, Math.ceil(h - limit)); owed = rate * Math.min(ov, 2) + e.after * Math.max(0, ov - 2); how = ov ? ov + " hour(s) late: " + inr(rate) + "/hour for the first 2, " + inr(e.after) + "/hour after = " + inr(owed) : "within the standard"; }
          else if (e.kind === "perhour") { var over = Math.max(0, Math.ceil(h - limit)); owed = Math.min(e.cap, over * rate); how = over ? over + " hour(s) late × " + inr(rate) + " = " + inr(over * rate) + " (maximum " + inr(e.cap) + ")" : "within the standard"; }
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
      title: "Gratuity not paid within 30 days of leaving",
      blurb: "10% a year simple interest from the day it fell due",
      regulator: "Labour law",
      source: {
        name: "Code on Social Security, 2020, Section 56 (in force 21 Nov 2025), continuing Section 7(3) and 7(3A) of the Payment of Gratuity Act, 1972; interest at 10% a year under Notification S.O. 874(E) of 1 October 1987, upheld by the Jharkhand High Court in December 2024",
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
          notes: ["The interest is mandatory and does not depend on your applying for gratuity.", "No interest is due if the delay was your fault and the employer got written permission from the controlling authority.", "10% is the rate notified on 1 October 1987 (S.O. 874(E)); courts hold it binding until a fresh notification replaces it."] };
        if (pending) res.notes.unshift("Still unpaid: interest keeps growing every day.");
        res.letter = { subject: "Interest on delayed payment of gratuity", facts: ["My gratuity of " + inr(amt) + " became payable on " + fmt(pay) + ".", "The law requires payment within 30 days, that is by " + fmt(due) + ".", pending ? "As of today it has not been paid." : "It was paid only on " + fmt(end) + "."], ask: "Please pay simple interest of " + inr(interest) + " at 10% a year for " + d + " days" + (pending ? ", along with the gratuity, continuing until payment" : "") + "." };
        return res;
      }
    },

    /* 9g --------------------------------------------------------------- */
    {
      id: "pension-delay",
      sector: "Employment",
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
      title: "Checked baggage lost, damaged or delayed",
      blurb: "Up to ₹20,000 domestic; up to 1,519 SDR international",
      regulator: "Carriage by Air Act",
      source: { name: "Carriage by Air Act, 1972 (baggage limit 1,519 SDR under Notification S.O. 1694(E), effective 28 Dec 2024) and the Government's notification of 17 January 2014 applying it to domestic flights (₹20,000 per passenger)", url: "https://www.indiacode.nic.in/bitstream/123456789/1658/1/AA1972-69.pdf" },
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
      title: "Buyer paid your MSME invoice late",
      blurb: "3 × Bank Rate, compounded monthly",
      regulator: "MSMED Act",
      source: {
        name: "Micro, Small and Medium Enterprises Development Act, 2006, Sections 15–16 (micro and small enterprises registered on Udyam)",
        url: "https://www.dcmsme.gov.in/publications/LegalFramework.pdf"
      },
      escalate: ESC.msme,
      fields: [
        { id: "amount", type: "number", label: "Invoice amount (₹)", required: true },
        { id: "accepted", type: "date", label: "Date the buyer accepted the goods or services", required: true },
        { id: "terms", type: "number", label: "Credit period agreed in writing, in days (blank if none)" },
        { id: "paid", type: "date", label: "Date payment was received (blank if still unpaid)" },
        { id: "rate", type: "number", label: "RBI Bank Rate % (6.25 since 4 Dec 2026 — change if your period differs)", default: String(CURRENT_BANK_RATE) }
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
      title: "Mobile network down for more than 24 hours",
      blurb: "Bill rebate (postpaid) or extra validity (prepaid)",
      regulator: "TRAI",
      source: {
        name: "TRAI Standards of Quality of Service of Access and Broadband Service Regulations, 2024, as amended by the Amendment Regulations, 2026 (13 of 2026) — wider outage definition from 1 Jan 2027",
        url: "https://www.trai.gov.in/sites/default/files/2026-12/Regulation_01122026.pdf"
      },
      escalate: ESC.trai,
      fields: [
        { id: "plan", type: "select", label: "Your connection", options: [
          { value: "post", label: "Postpaid" },
          { value: "pre", label: "Prepaid" }
        ] },
        { id: "days", type: "number", label: "Outage days (count each calendar day with more than 12 hours of outage as one day)", required: true },
        { id: "rent", showIf: function (v) { return v.plan === "post"; }, type: "number", label: "Postpaid: monthly plan rent (₹)" },
        { id: "cycle", showIf: function (v) { return v.plan === "post"; }, type: "number", label: "Postpaid: days in the billing cycle", default: "30" }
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

  /* ================= version 3: accidents, education, transfers, gratuity amount ================= */
  ESC.mact = ["Hit-and-run: apply in Form I to the Claims Enquiry Officer (usually the Sub-Divisional Magistrate) of the area where the accident happened.", "Known vehicle: claim from the vehicle's insurer, or file before the Motor Accidents Claims Tribunal.", "Keep the FIR, post-mortem or injury report, and identity and bank documents ready."];
  ESC.rct = ["File a claim application before the Railway Claims Tribunal bench for the area.", "Attach the ticket or other proof of travel, the police or railway report, and medical or post-mortem papers.", "Ex gratia relief paid by the Railways on the spot is separate and is not deducted."];
  ESC.injury = ["Write to the employer with the accident date, wages and medical papers.", "If the employer does not pay within one month, apply to the competent authority (Commissioner for Employees' Compensation) of your area.", "Where the employee is covered by ESI, claim the ESI benefit instead."];
  ESC.ugc = ["Apply in writing to the institution for the refund and keep the acknowledgement.", "If it is not refunded in 15 days, complain to the university and to the UGC through its student grievance portal on ugc.gov.in.", "You can also go to the consumer commission."];
  esc("mact", "The Claims Enquiry Officer / Motor Accidents Claims Tribunal", 30);
  esc("rct", "The Registrar, Railway Claims Tribunal", 30);
  esc("injury", "The Competent Authority (Commissioner for Employees' Compensation)", 30, true);
  esc("ugc", "The Secretary, University Grants Commission, New Delhi", 15, true);
  var EC_FACTOR = [228.54,227.49,226.38,225.22,224.00,222.71,221.37,219.95,218.47,216.91,215.28,213.57,211.79,209.92,207.98,205.95,203.85,201.66,199.40,197.06,194.64,192.14,189.56,186.90,184.17,181.37,178.49,175.54,172.52,169.44,166.29,163.07,159.80,156.47,153.09,149.67,146.20,142.68,139.13,135.56,131.95,128.33,124.70,121.05,117.41,113.77,110.14,106.52,102.93,99.37];
  function ecFactor(age) { age = Math.floor(age); if (age < 16) age = 16; if (age > 65) age = 65; return EC_FACTOR[age - 16]; }
  var SOC_CODE = "https://www.indiacode.nic.in/bitstream/123456789/16823/1/aA2020-36.pdf";

  RULES.push(
    {
      id: "neft-delay", sector: "Banking & payments", regulator: "RBI",
      title: "NEFT transfer credited or returned late",
      blurb: "Repo rate + 2% a year for the days of delay",
      source: { name: "RBI circulars DPSS (CO) EPPD No. 477/04.03.01/2010-11, 1 Sep 2010 and No. 1204/04.03.01/2011-12, 5 Jan 2012 — penal interest at the RBI LAF repo rate plus two per cent for delayed credit or return of NEFT transactions; RBI NEFT FAQ (credit expected within two hours of batch settlement)", url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=5976" },
      escalate: ESC.rbi,
      fields: [
        { id: "amount", type: "number", label: "Amount of the transfer (₹)", required: true },
        { id: "days", type: "number", label: "Days the credit or the return was delayed", required: true },
        { id: "repo", type: "number", label: "RBI repo rate % on that date (see rbi.org.in)", required: true }
      ],
      compute: function (v) {
        var a = num(v.amount), d = num(v.days), r = num(v.repo);
        if (!(a > 0)) return { error: "Enter the amount." };
        if (!(d > 0)) return { error: "Enter the days of delay." };
        if (!(r > 0)) return { error: "Enter the repo rate." };
        var i = round2(a * (r + 2) / 100 * d / 365);
        return { amount: i, lateDays: d,
          lines: ["Penal interest rate: repo " + r + "% + 2% = " + (r + 2) + "% a year", inr(a) + " × " + (r + 2) + "% × " + d + "/365 = " + inr(i)],
          notes: ["The beneficiary should be credited within two hours of the batch settlement; if credit is not possible the money must be returned to the sender.", "RBI told banks to pay this on their own, without waiting for a claim, and not to avoid it by back-dating the credit.", "RBI has since withdrawn these stand-alone circulars; the penal-interest rule now sits in the NEFT Procedural Guidelines (January 2024). Its current FAQ confirms penal interest is payable but does not state the rate, so confirm the rate with your bank."],
          letter: { subject: "Penal interest for delayed credit / return of NEFT transaction", facts: ["An NEFT transfer of " + inr(a) + " was credited / returned " + d + " day(s) late. UTR: [number].", "RBI requires penal interest at the repo rate plus two per cent for the period of delay."], ask: "Please credit penal interest of " + inr(i) + "." } };
      }
    },
    {
      id: "road-accident", sector: "Accidents", regulator: "MV Act",
      title: "Death or serious injury in a road accident",
      blurb: "₹5 lakh / ₹2.5 lakh without proving fault; ₹2 lakh / ₹50,000 for hit-and-run",
      source: { name: "Motor Vehicles Act, 1988, Section 164 (no-fault compensation) and Section 161 with the Compensation to Victims of Hit and Run Motor Accidents Scheme, 2022 (in force 1 April 2022)", url: "https://dmsouthwest.delhi.gov.in/hit-and-run-compensation-scheme/" },
      escalate: ESC.mact,
      fields: [
        { id: "kind", type: "select", label: "The vehicle that caused it", options: [{ value: "known", label: "Is known (claim from its owner or insurer)" }, { value: "hit", label: "Could not be traced (hit-and-run)" }] },
        { id: "harm", type: "select", label: "What happened to the victim", options: [{ value: "death", label: "Death" }, { value: "hurt", label: "Grievous hurt" }] }
      ],
      compute: function (v) {
        var hit = v.kind === "hit", death = v.harm !== "hurt";
        var amt = hit ? (death ? 200000 : 50000) : (death ? 500000 : 250000);
        return { amount: amt,
          lines: [(hit ? "Hit-and-run scheme: " : "Section 164, no proof of fault needed: ") + inr(amt) + " for " + (death ? "death" : "grievous hurt")],
          notes: hit ? ["Paid from the Motor Vehicle Accident Fund. The police must tell victims about the scheme within one month.", "Any amount already paid for cashless treatment under Section 162 is deducted."] : ["You do not have to prove that the driver or owner was at fault.", "A larger amount based on age and income can be claimed before the Motor Accidents Claims Tribunal by proving fault; this fixed sum is the floor, not the ceiling."],
          letter: { subject: "Claim for compensation — " + (hit ? "hit-and-run motor accident (Scheme of 2022)" : "Section 164, Motor Vehicles Act 1988"), facts: ["The accident took place on [date] at [place]. FIR number: [number].", "It resulted in " + (death ? "the death of [name]" : "grievous hurt to me") + "."], ask: "Please pay the fixed compensation of " + inr(amt) + "." } };
      }
    },
    {
      id: "rail-accident", sector: "Accidents", regulator: "Railways Act",
      title: "Death or injury in a train accident or untoward incident",
      blurb: "₹8 lakh for death; ₹64,000 to ₹8 lakh for injuries",
      source: { name: "Railways Act, 1989, Sections 124 and 124A with the Railway Accidents and Untoward Incidents (Compensation) Rules, 1990, Schedule (as amended with effect from 1 January 2017)", url: "https://future.indiankanoon.org/doc/90797062/" },
      escalate: ESC.rct,
      fields: [{ id: "harm", type: "select", label: "What happened to the passenger", options: [{ value: "death", label: "Death" }, { value: "major", label: "Loss of both hands, or another injury listed at ₹8 lakh in the Schedule" }, { value: "other", label: "Another injury listed in the Schedule" }] }],
      compute: function (v) {
        if (v.harm === "other") return { amount: 0, info: true, lines: ["The Schedule fixes an amount for each listed injury, from ₹64,000 to ₹8,00,000.", "Find your injury in the Schedule (link below) to get the exact figure."], notes: ["For an injury that is not listed, the Tribunal fixes a reasonable amount."] };
        return { amount: 800000, lines: ["Schedule amount: " + inr(800000)],
          notes: ["Covers passengers with a valid ticket, including platform-ticket holders, and applies whether or not the Railways were at fault.", "Untoward incidents include falling from a train, and violent attacks, robbery or rioting on a train or at a station."],
          letter: { subject: "Claim for compensation under Section 124 / 124A, Railways Act 1989", facts: ["The incident took place on [date] at [station / between stations] on train [number].", "The passenger held a valid ticket: [PNR / ticket number]."], ask: "Please award compensation of " + inr(800000) + " as fixed in the Schedule." } };
      }
    },
    {
      id: "work-injury", sector: "Accidents", regulator: "Labour law",
      title: "Death or disablement from an accident at work",
      blurb: "50% or 60% of monthly wages × an age factor",
      source: { name: "Code on Social Security, 2020, Chapter VII, Sections 76 and 77 and the Sixth Schedule (in force 21 November 2025; earlier the Employees' Compensation Act, 1923)", url: SOC_CODE },
      escalate: ESC.injury,
      fields: [
        { id: "harm", type: "select", label: "Result of the accident", options: [{ value: "death", label: "Death" }, { value: "total", label: "Permanent total disablement" }, { value: "partial", label: "Permanent partial disablement" }] },
        { id: "wages", type: "number", label: "Monthly wages (₹)", required: true },
        { id: "age", type: "number", label: "Age at last birthday (completed years)", required: true },
        { id: "pct", showIf: function (v) { return v.harm === "partial"; }, type: "number", label: "Loss of earning capacity % (from the Schedule or the doctor's assessment)", required: true }
      ],
      compute: function (v) {
        var w = num(v.wages), age = num(v.age);
        if (!(w > 0)) return { error: "Enter the monthly wages." };
        if (!(age > 0)) return { error: "Enter the age." };
        var f = ecFactor(age), share = v.harm === "death" ? 0.5 : 0.6;
        var amt = round2(share * w * f), lines = [(share * 100) + "% of " + inr(w) + " × factor " + f.toFixed(2) + " (age " + Math.floor(age) + ") = " + inr(amt)];
        if (v.harm === "partial") { var p = num(v.pct); if (!(p > 0 && p <= 100)) return { error: "Enter the loss of earning capacity (1 to 100)." }; amt = round2(amt * p / 100); lines.push("× " + p + "% loss of earning capacity = " + inr(amt)); }
        var notes = ["Under the earlier law, wages were counted only up to ₹15,000 a month (S.O. 71(E), 3 January 2020). We found no fresh notification under Section 76(3) of the Code, so if wages are higher, also work it out at ₹15,000: the employer may pay on that figure.", "If the employer does not pay within one month, the authority can add interest and damages of up to 50% of the arrears.", "Medical expenses for the injury are reimbursed separately."];
        if (v.harm === "death") notes.unshift("Funeral expenses of at least ₹15,000 are payable in addition.");
        return { amount: amt, lines: lines, notes: notes,
          letter: { subject: "Claim for employees' compensation — Section 76, Code on Social Security 2020", facts: ["The accident arose out of and in the course of employment on [date] at [workplace].", "Monthly wages were " + inr(w) + " and the employee's age was " + Math.floor(age) + " years."], ask: "Please pay compensation of " + inr(amt) + (v.harm === "death" ? ", plus funeral expenses" : "") + "." } };
      }
    },
    {
      id: "gratuity-amount", sector: "Employment", regulator: "Labour law",
      title: "How much gratuity am I owed?",
      blurb: "15 days' wages for every year of service",
      source: { name: "Code on Social Security, 2020, Section 53 (in force 21 November 2025; earlier the Payment of Gratuity Act, 1972, Section 4)", url: SOC_CODE },
      escalate: ESC.labour,
      fields: [
        { id: "kind", type: "select", label: "How the job ended", options: [{ value: "reg", label: "Resignation, retirement or superannuation" }, { value: "fte", label: "A fixed-term contract ended" }, { value: "dd", label: "Death or disablement" }] },
        { id: "wages", type: "number", label: "Last monthly wages: basic pay + dearness allowance (₹)", required: true },
        { id: "years", type: "number", label: "Completed years of service", required: true },
        { id: "months", type: "number", label: "Extra months beyond those years" }
      ],
      compute: function (v) {
        var w = num(v.wages), y = Math.floor(num(v.years)), m = num(v.months);
        if (!(w > 0)) return { error: "Enter the last monthly wages." };
        if (!(num(v.years) >= 0) || v.years === "" || v.years == null) return { error: "Enter the years of service." };
        if (!(m > 0)) m = 0;
        var cap = 2000000, notes = [], lines = [], g;
        if (v.kind === "reg" && y < 5) return { amount: 0, lines: ["Gratuity on resignation or retirement needs at least 5 years of continuous service (3 years for working journalists)."], notes: ["The 5-year condition does not apply on death, disablement, or the end of a fixed-term contract."] };
        if (v.kind === "reg") { var yrs = y + (m > 6 ? 1 : 0); g = w * 15 / 26 * yrs; lines.push("Years counted: " + yrs + (m > 6 ? " (a part-year of more than six months counts as a full year)" : "")); lines.push(inr(w) + " × 15/26 × " + yrs + " = " + inr(g)); }
        else { var t = y + m / 12; g = w * 15 / 26 * t; lines.push("Paid in proportion to service: " + y + " years " + m + " months"); lines.push(inr(w) + " × 15/26 × " + t.toFixed(2) + " = " + inr(g)); }
        g = round2(g);
        if (g > cap) { lines.push("Limited to the notified ceiling of " + inr(cap)); g = cap; }
        notes.push("The ceiling is ₹20 lakh, notified by the Central Government (S.O. 1420(E), 29 March 2018) and still the working figure under the Code. Your employer may pay more under its own scheme.", "It must be paid within 30 days. If it is late, use the 'Gratuity not paid within 30 days' check for the interest.", "Employees in a seasonal establishment get 7 days' wages for each season instead.");
        return { amount: g, lines: lines, notes: notes,
          letter: { subject: "Payment of gratuity — Section 53, Code on Social Security 2020", facts: ["My employment ended on [date] after " + y + " years" + (m ? " and " + m + " months" : "") + " of continuous service.", "My last drawn monthly wages were " + inr(w) + "."], ask: "Please pay gratuity of " + inr(g) + " within 30 days." } };
      }
    },
    {
      id: "fee-refund", sector: "Education", regulator: "UGC",
      title: "College refused to refund fees after I withdrew admission",
      blurb: "Full refund up to 30 September; at most ₹1,000 cut in October",
      source: { name: "UGC Fee Refund Policy, D.O. No. F.12-5/2024(FNT/NET)-FeeNivaran dated 27 October 2025 (continues for later sessions until replaced), read with the UGC notification of October 2018 on Refund of Fees and Non-Retention of Original Certificates", url: "https://gsv.ac.in/wp-content/uploads/2026/08/GSV_Withdrawal-and-Fee-Refund-Policy-2026-27.pdf" },
      escalate: ESC.ugc,
      fields: [
        { id: "fee", type: "number", label: "Fees paid (₹)", required: true },
        { id: "withdrew", type: "date", label: "Date you cancelled or withdrew", required: true },
        { id: "late", type: "check", label: "My course's admissions stayed open after 31 October" },
        { id: "last", showIf: function (v) { return !!v.late; }, type: "date", label: "Formally notified last date of admission" }
      ],
      compute: function (v) {
        var fee = num(v.fee), w = D(v.withdrew);
        if (!(fee > 0)) return { error: "Enter the fees paid." };
        if (!w) return { error: "Enter the date you withdrew." };
        var y = w.getUTCFullYear() - (w.getUTCMonth() < 3 ? 1 : 0);
        var c1 = D(y + "-09-30"), c2 = D(y + "-10-31");
        var refund, lines = [], notes = ["The refund must be made within 15 days of your written request.", "The institution must also return your original certificates; it cannot hold them back.", "This is UGC policy for universities and colleges under it; some professional courses have their own regulator's rules."];
        if (w <= c1) { refund = fee; lines.push("Withdrawn on or before " + fmt(c1) + ": full refund."); }
        else if (w <= c2) { refund = Math.max(0, fee - 1000); lines.push("Withdrawn between 1 and 31 October: refund after a processing fee of at most ₹1,000."); lines.push(inr(fee) + " − " + inr(1000) + " = " + inr(refund)); }
        else {
          var L = v.late ? D(v.last) : null;
          if (!L) return { amount: 0, info: true, lines: ["After 31 October the refund depends on the formally notified last date of admission.", "Tick the box above and enter that date."], notes: notes };
          var before = diffDays(w, L), pct = before >= 15 ? 100 : before >= 0 ? 90 : -before <= 15 ? 80 : -before <= 30 ? 50 : 0;
          refund = round2(fee * pct / 100);
          var cut = pct === 100 ? Math.min(round2(fee * 0.05), 5000) : 0;
          lines.push(before >= 0 ? "Withdrawn " + before + " day(s) before the last date of admission" : "Withdrawn " + (-before) + " day(s) after the last date of admission");
          lines.push("Refund slab: " + pct + "% of " + inr(fee) + " = " + inr(refund));
          if (cut) { refund = round2(refund - cut); lines.push("Less processing charge of up to 5% of the fees, at most ₹5,000: " + inr(cut) + " → at least " + inr(refund)); }
          notes.unshift("Slabs: 100% (15 days or more before the last date), 90% (less than 15 days before), 80% (up to 15 days after), 50% (16 to 30 days after), nil after that. Caution money and security deposits are refunded in full.");
        }
        return { amount: refund, lines: lines, notes: notes,
          letter: { subject: "Refund of fees on withdrawal of admission — UGC Fee Refund Policy", facts: ["I paid fees of " + inr(fee) + " for admission to [course].", "I cancelled / withdrew my admission in writing on " + fmt(w) + "."], ask: "Please refund " + inr(refund) + " within 15 days and return my original certificates." } };
      }
    }
  );

  /* ---------------- third stage: consumer commission ---------------- */
  var CONSUMER_SECTORS = ["Banking & payments", "Insurance", "Air travel", "Housing", "Electricity", "Telecom", "Education"];
  var CC_FEES = [[500000, 0], [1000000, 200], [2000000, 400], [5000000, 1000], [10000000, 2000], [20000000, 2500], [40000000, 3000], [60000000, 4000], [80000000, 5000], [100000000, 6000], [Infinity, 7500]];
  function consumerForum(paid) {
    paid = num(paid);
    if (!(paid > 0)) return null;
    var fee = 0; for (var i = 0; i < CC_FEES.length; i++) if (paid <= CC_FEES[i][0]) { fee = CC_FEES[i][1]; break; }
    return { fee: fee, forum: paid <= 5000000 ? "District Consumer Disputes Redressal Commission" : paid <= 20000000 ? "State Consumer Disputes Redressal Commission" : "National Consumer Disputes Redressal Commission",
      source: "Consumer Protection (Jurisdiction of the District Commission, the State Commission and the National Commission) Rules, 2021 and the fee table in Rule 7 as substituted by G.S.R. 606(E) of 17 August 2023" };
  }
  function buildConsumerComplaint(rule, result, paid) {
    var f = consumerForum(paid);
    if (!f || !result || !result.letter) return "";
    var L = result.letter, out = ["BEFORE THE " + f.forum.toUpperCase() + ", [DISTRICT / STATE]", "", "Consumer Complaint No. ____ of " + today().getUTCFullYear(), "", "[Your name, address] ... Complainant", "versus", "[Name and address of the bank / insurer / company] ... Opposite Party", "",
      "COMPLAINT UNDER SECTION 35 OF THE CONSUMER PROTECTION ACT, 2019", "",
      "1. The complainant paid " + inr(num(paid)) + " as consideration to the opposite party for [service]."];
    L.facts.forEach(function (x, i) { out.push((i + 2) + ". " + x); });
    var n = L.facts.length + 2;
    out.push(n + ". The opposite party is bound by: " + (result.source || rule.source).name + ". Its failure is a deficiency in service.");
    out.push((n + 1) + ". The complainant wrote to the opposite party on [date] and to " + (rule.escalate.to || "the regulator") + " on [date], without relief.");
    out.push((n + 2) + ". This Commission has jurisdiction: the consideration paid is " + inr(num(paid)) + " and the opposite party works for gain at [place]. The complaint is within two years of the cause of action.");
    out.push("", "PRAYER: Direct the opposite party to pay " + inr(result.amount) + " with interest, compensation for harassment, and the costs of this complaint.", "",
      "Fee payable: " + (f.fee ? inr(f.fee) : "nil") + ". File online at e-jagriti.gov.in or at the Commission's office, with an affidavit and copies of all documents.", "", "Place: [ ]    Date: " + fmt(today()), "[Signature of complainant]");
    return out.join("\n");
  }
  function isConsumer(rule) { return CONSUMER_SECTORS.indexOf(rule.sector) >= 0; }

  /* ================= version 3.1: farmers, deposits, retrenchment, LPG, post, air accidents ================= */
  ESC.dicgc = ["Give the bank your claim willingness and an alternate bank account as soon as the RBI restrictions start, so your name is on the list the bank sends to DICGC within 45 days.", "If you are not paid within 90 days, write to DICGC and to the RBI.", "Keep your passbook or deposit receipts."];
  ESC.crop = ["Complain to the insurance company and the bank or CSC where you enrolled; keep the application number.", "Escalate to the District Level Grievance Redressal Committee under PMFBY.", "From Kharif 2024 the 12% penalty is calculated automatically on the National Crop Insurance Portal: ask for it to be credited."];
  ESC.cane = ["Write to the sugar mill with your delivery slips and ask for the price with interest.", "Complain to the Cane Commissioner or District Collector of your State, who can recover dues as arrears of land revenue."];
  ESC.retrench = ["Ask the employer in writing for the compensation, notice pay and re-skilling fund credit.", "Raise an industrial dispute before the conciliation officer of the appropriate Government.", "You can then go to the Industrial Tribunal."];
  ESC.lpg = ["Tell your LPG distributor and the oil company in writing at once; they report the accident to the insurer.", "Keep the police report, death or post-mortem certificate, and original medical bills.", "If the claim is not settled, complain on the oil company's grievance portal and then to the consumer commission."];
  ESC.post = ["Complain at the post office of booking, or online on the India Post portal, within three months of booking.", "If unresolved, write to the Postmaster General of the circle; then the consumer commission."];
  ESC.air = ["Write to the airline's grievance officer with your ticket and medical or death records.", "Claim within two years of the accident.", "If unresolved, file in the consumer commission; claims above the first tier need proof that the airline was at fault — or the airline must prove it was not."];
  esc("dicgc", "The Deposit Insurance and Credit Guarantee Corporation, Mumbai", 90, true);
  esc("crop", "The District Level Grievance Redressal Committee (PMFBY)", 30);
  esc("cane", "The Cane Commissioner of the State", 15);
  esc("retrench", "The Conciliation Officer, Labour Department", 30);
  esc("lpg", "The Grievance Officer of the oil marketing company (IOCL / BPCL / HPCL)", 30);
  esc("post", "The Postmaster General of the postal circle", 30);
  esc("air", "The Grievance Officer of the airline", 30);

  RULES.push(
    {
      id: "deposit-insurance", sector: "Banking & payments", regulator: "DICGC",
      title: "My bank failed or was put under RBI restrictions",
      blurb: "Deposits insured up to ₹5 lakh, paid within 90 days",
      source: { name: "Deposit Insurance and Credit Guarantee Corporation Act, 1961, Sections 16 and 18A (in force 1 September 2021); cover of ₹5 lakh per depositor per bank from 4 February 2020", url: "https://dicgc.org.in/sites/default/files/2024-09/Claims%20FAQs_Banks_0.pdf" },
      escalate: ESC.dicgc,
      fields: [
        { id: "bal", type: "number", label: "Total of all your deposits in that bank, principal plus interest, held in the same name and capacity (₹)", required: true },
        { id: "owe", type: "number", label: "Any loan you owe the same bank (₹, optional)" },
        { id: "aid", type: "date", label: "Date the RBI restrictions (All-Inclusive Directions) started" }
      ],
      compute: function (v) {
        var b = num(v.bal), o = num(v.owe);
        if (!(b > 0)) return { error: "Enter your deposit balance." };
        if (!(o > 0)) o = 0;
        var net = Math.max(0, b - o), amt = Math.min(net, 500000), lines = [];
        if (o) lines.push("Deposits " + inr(b) + " − loan set off " + inr(o) + " = " + inr(net));
        lines.push("Insured: the lower of " + inr(net) + " and " + inr(500000) + " = " + inr(amt));
        var res = { amount: amt, lines: lines,
          notes: ["The ₹5 lakh limit is per depositor per bank, covering principal and interest. Deposits in different branches of the same bank are added together.", "Accounts held in a different capacity (for example a joint account, or as a partner or guardian) get a separate ₹5 lakh.", "If the bank goes into liquidation instead, DICGC pays within 2 months of getting the claim list from the liquidator."] };
        var aid = D(v.aid);
        if (aid) { var due = addDays(aid, 90); res.due = due; res.lines.push("Payable within 90 days of the restrictions: by " + fmt(due)); }
        res.letter = { subject: "Claim for deposit insurance — Section 18A, DICGC Act 1961", facts: ["I hold deposits of " + inr(b) + " with [bank], which was placed under All-Inclusive Directions on " + (aid ? fmt(aid) : "[date]") + ".", "My alternate bank account for payment: [account details]."], ask: "Please include my claim of " + inr(amt) + " in the list sent to DICGC and pay it within 90 days." };
        return res;
      }
    },
    {
      id: "crop-insurance", sector: "Farming", regulator: "PMFBY",
      title: "Crop insurance (PMFBY) claim paid late",
      blurb: "Insurer pays 12% a year for the delay",
      source: { name: "Pradhan Mantri Fasal Bima Yojana — Revamped Operational Guidelines: 12% a year penal interest payable by the insurance company to farmers for delayed claims (Lok Sabha answers of 2024–25)", url: "https://eparlib.sansad.in/bitstream/123456789/2985398/1/AU2508_gdhK8C.pdf" },
      escalate: ESC.crop,
      fields: [
        { id: "amount", type: "number", label: "Claim amount (₹)", required: true },
        { id: "cutoff", type: "date", label: "Prescribed cut-off date for paying the claim (ask the bank, CSC or insurer)", required: true },
        { id: "paid", type: "date", label: "Date the claim reached your account (blank if still unpaid)" }
      ],
      compute: function (v) {
        var a = num(v.amount), c = D(v.cutoff);
        if (!(a > 0)) return { error: "Enter the claim amount." };
        if (!c) return { error: "Enter the cut-off date." };
        var start = addDays(c, 10), pending = !D(v.paid), end = pending ? today() : D(v.paid);
        var late = Math.max(0, diffDays(start, end)), i = round2(a * 0.12 * late / 365);
        var res = { amount: i, lateDays: late, due: start, pending: pending,
          lines: ["Penalty runs for delay beyond 10 days of the cut-off: from " + fmt(start), (pending ? "Still unpaid as of " : "Paid on ") + fmt(end), inr(a) + " × 12% × " + late + "/365 = " + inr(i)],
          notes: ["The penalty applies only where the State sent the yield or crop-loss data and paid its share of premium subsidy on time; otherwise the delay is on the State, which pays 12% to the insurer.", "From Kharif 2024 the penalty is calculated automatically on the National Crop Insurance Portal."] };
        if (pending) res.notes.unshift("Still unpaid: the penalty keeps growing every day.");
        res.letter = { subject: "Penal interest on delayed PMFBY claim", facts: ["My PMFBY claim of " + inr(a) + " for [crop, season] was due by the cut-off date of " + fmt(c) + ". Application number: [number].", pending ? "As of today it has not been paid." : "It was paid only on " + fmt(end) + "."], ask: "Please pay penal interest of " + inr(i) + " at 12% a year as required by the PMFBY Operational Guidelines." };
        return res;
      }
    },
    {
      id: "cane-dues", sector: "Farming", regulator: "Sugarcane Order",
      title: "Sugar mill paid for my sugarcane late",
      blurb: "15% a year after 14 days from delivery",
      source: { name: "Sugarcane (Control) Order, 1966, Clause 3(3) and 3(3A) — price within 14 days of delivery, then interest at 15% a year", url: "https://future.indiankanoon.org/doc/37174295/" },
      escalate: ESC.cane,
      fields: [
        { id: "amount", type: "number", label: "Cane price due (₹)", required: true },
        { id: "delivered", type: "date", label: "Date of delivery", required: true },
        { id: "paid", type: "date", label: "Date paid (blank if still unpaid)" }
      ],
      compute: function (v) {
        var a = num(v.amount), d = D(v.delivered);
        if (!(a > 0)) return { error: "Enter the amount due." };
        if (!d) return { error: "Enter the date of delivery." };
        var due = addDays(d, 14), pending = !D(v.paid), end = pending ? today() : D(v.paid);
        var late = Math.max(0, diffDays(due, end)), i = round2(a * 0.15 * late / 365);
        var res = { amount: i, lateDays: late, due: due, pending: pending,
          lines: ["Due within 14 days of delivery: " + fmt(due), (pending ? "Still unpaid as of " : "Paid on ") + fmt(end), inr(a) + " × 15% × " + late + "/365 = " + inr(i)],
          notes: ["The 14 days can differ only if you agreed otherwise in writing.", "Some States have their own cane laws with different interest rules (Uttar Pradesh, for example, has 12% with power to waive); the Central order's 15% is the baseline.", "Interest paid to a cane growers' society must be passed on to you."] };
        if (pending) res.notes.unshift("Still unpaid: interest keeps growing every day.");
        res.letter = { subject: "Interest on delayed cane price — Clause 3(3A), Sugarcane (Control) Order 1966", facts: ["I delivered sugarcane worth " + inr(a) + " on " + fmt(d) + ". Delivery slip: [number].", pending ? "As of today the price has not been paid." : "The price was paid only on " + fmt(end) + "."], ask: "Please pay interest of " + inr(i) + " at 15% a year for the delay beyond 14 days." };
        return res;
      }
    },
    {
      id: "retrenchment", sector: "Employment", regulator: "Labour law",
      title: "I was retrenched (laid off permanently)",
      blurb: "15 days' average pay per year + a month's notice pay",
      source: { name: "Industrial Relations Code, 2020, Section 70 (in force 21 November 2025; earlier Section 25F of the Industrial Disputes Act, 1947) and Section 83 (worker re-skilling fund)", url: "https://future.indiankanoon.org/doc/56456319/" },
      escalate: ESC.retrench,
      fields: [
        { id: "pay", type: "number", label: "Average monthly pay (basic + dearness allowance + other cash allowances) (₹)", required: true },
        { id: "years", type: "number", label: "Completed years of continuous service", required: true },
        { id: "months", type: "number", label: "Extra months beyond those years" },
        { id: "notice", type: "check", label: "I was not given one month's written notice" }
      ],
      compute: function (v) {
        var p = num(v.pay), y = Math.floor(num(v.years)), m = num(v.months);
        if (!(p > 0)) return { error: "Enter your average monthly pay." };
        if (!(m > 0)) m = 0;
        if (y < 1) return { amount: 0, lines: ["Retrenchment compensation needs at least one year of continuous service."], notes: [] };
        var yrs = y + (m > 6 ? 1 : 0), daily = p / 30, comp = round2(daily * 15 * yrs), np = v.notice ? p : 0, rf = round2(daily * 15);
        var total = round2(comp + np);
        var lines = ["Years counted: " + yrs + (m > 6 ? " (a part-year over six months counts)" : ""), "15 days' average pay × " + yrs + " = " + inr(p) + " ÷ 30 × 15 × " + yrs + " = " + inr(comp)];
        if (np) lines.push("Plus one month's pay in lieu of notice: " + inr(np));
        lines.push("Total from the employer: " + inr(total));
        return { amount: total, lines: lines,
          notes: ["The employer must also deposit 15 days' wages (about " + inr(rf) + ") into the worker re-skilling fund, credited to you within 45 days.", "This uses a 30-day month. Some employers and courts divide monthly pay by 26 for monthly-rated workers, which gives about " + inr(round2(p / 26 * 15 * yrs)) + ".", "In establishments with 300 or more workers, retrenchment needs prior government permission and three months' notice.", "Gratuity is separate: use the gratuity check."],
          letter: { subject: "Retrenchment compensation — Section 70, Industrial Relations Code 2020", facts: ["I was retrenched on [date] after " + y + " years" + (m ? " and " + m + " months" : "") + " of continuous service.", "My average monthly pay was " + inr(p) + "."], ask: "Please pay " + inr(total) + " and confirm the re-skilling fund credit." } };
      }
    },
    {
      id: "lpg-accident", sector: "Accidents", regulator: "Oil companies",
      title: "Accident from an LPG cylinder at home",
      blurb: "₹6 lakh per death; medical costs up to ₹2 lakh each",
      source: { name: "Public Liability Policy for Oil Industries taken by IOCL, BPCL and HPCL (Ministry of Petroleum and Natural Gas, Parliament answers and press releases)", url: "https://pib.gov.in/PressReleasePage.aspx?PRID=1983560" },
      escalate: ESC.lpg,
      fields: [
        { id: "deaths", type: "number", label: "Number of people who died" },
        { id: "injured", type: "number", label: "Number of people injured" },
        { id: "med", type: "number", label: "Total medical bills for the injured (₹)" },
        { id: "prop", type: "number", label: "Damage to the house and belongings (₹)" }
      ],
      compute: function (v) {
        var dn = Math.max(0, Math.floor(num(v.deaths) || 0)), inj = Math.max(0, Math.floor(num(v.injured) || 0)), med = num(v.med) || 0, prop = num(v.prop) || 0;
        if (!dn && !inj && !prop) return { error: "Enter at least one death, injury or property loss." };
        var d = dn * 600000, m = Math.min(med, inj * 200000, 3000000), pr = Math.min(prop, 200000), tot = d + m + pr, lines = [];
        if (dn) lines.push(dn + " death(s) × ₹6,00,000 = " + inr(d));
        if (med) lines.push("Medical: " + inr(med) + ", limited to ₹2 lakh per injured person and ₹30 lakh per event → " + inr(m));
        if (prop) lines.push("Property: " + inr(prop) + ", limited to ₹2 lakh per event → " + inr(pr));
        lines.push("Total claim: " + inr(tot));
        return { amount: tot, lines: lines,
          notes: ["Covers accidents where LPG is the cause, at the customer's registered premises, for the customer and others present, whether or not anyone was at fault. Immediate relief of up to ₹25,000 per person may be paid.", "You pay no premium; the cover comes with every registered LPG connection.", "The distributor's own third-party insurance is separate.", "Claims above these amounts can be pursued against the distributor or oil company by proving fault."],
          letter: { subject: "Claim under the oil industry public liability policy — LPG accident", facts: ["An LPG accident took place at my registered premises on [date]. Consumer number: [number]. Police report: [number].", "It caused " + (dn ? dn + " death(s), " : "") + (inj ? inj + " injury(ies), " : "") + "and property damage of " + inr(prop) + "."], ask: "Please forward the claim to the insurer and pay " + inr(tot) + "." } };
      }
    },
    {
      id: "speed-post", sector: "Post & courier", regulator: "India Post",
      title: "Speed Post or registered article delayed, lost or damaged",
      blurb: "Delay: charges refunded; loss: double charges up to ₹1,000",
      source: { name: "Indian Post Office Rules, Rule 66B (Speed Post) and India Post's published compensation policy", url: "https://www.indiapost.gov.in/mailproducts/premiumservices" },
      escalate: ESC.post,
      fields: [
        { id: "kind", type: "select", label: "What happened?", options: [{ value: "delay", label: "Speed Post delivered late" }, { value: "loss", label: "Speed Post lost, pilfered or damaged" }, { value: "reg", label: "Registered article lost or damaged" }] },
        { id: "fee", showIf: function (v) { return v.kind !== "reg"; }, type: "number", label: "Speed Post charges paid (₹)", required: true }
      ],
      compute: function (v) {
        var k = v.kind || "delay", f = num(v.fee), amt, lines;
        if (k === "reg") { amt = 100; lines = ["Registered article: compensation up to ₹100"]; }
        else {
          if (!(f > 0)) return { error: "Enter the charges paid." };
          if (k === "delay") { amt = f; lines = ["Delay: refund of the Speed Post charges = " + inr(f)]; }
          else { amt = Math.min(2 * f, 1000); lines = ["Loss or damage: double the charges (" + inr(2 * f) + ") or ₹1,000, whichever is less = " + inr(amt)]; }
        }
        return { amount: amt, lines: lines,
          notes: ["Complain within three months of booking.", "For valuable contents, the only way to recover their full value is to book as an insured article; consumer commissions generally cannot award more than these statutory amounts."],
          letter: { subject: "Compensation for " + (k === "delay" ? "delayed" : "lost / damaged") + " postal article — Rule 66B", facts: ["I booked article number [number] on [date] at [post office].", k === "delay" ? "It was delivered after the published delivery norm." : "It was lost or arrived damaged."], ask: "Please pay compensation of " + inr(amt) + "." } };
      }
    },
    {
      id: "air-accident", sector: "Accidents", regulator: "Carriage by Air Act",
      title: "Death or injury on a flight",
      blurb: "Airline liable without proof of fault up to ₹20 lakh (domestic) / 151,880 SDR (international)",
      source: { name: "Carriage by Air Act, 1972, Third Schedule, Rule 21 (151,880 SDR from 28 December 2024, S.O. 1694(E)), and the notification of 17 January 2014 applying it to domestic flights (₹20 lakh)", url: "https://egazette.gov.in/WriteReadData/2026/271524.pdf" },
      escalate: ESC.air,
      fields: [
        { id: "route", type: "select", label: "Flight", options: [{ value: "dom", label: "Domestic" }, { value: "intl", label: "International" }] },
        { id: "loss", type: "number", label: "Proven loss to the family or the passenger (₹, optional)" },
        { id: "sdr", showIf: function (v) { return v.route === "intl"; }, type: "number", label: "Rupees per SDR today (see the RBI or IMF website)", required: true }
      ],
      compute: function (v) {
        var intl = v.route === "intl", tier;
        if (intl) { var s = num(v.sdr); if (!(s > 0)) return { error: "Enter the rupee value of one SDR." }; tier = round2(151880 * s); }
        else tier = 2000000;
        var loss = num(v.loss), amt = loss > 0 ? loss : tier;
        var lines = ["First tier (airline cannot deny liability): " + (intl ? "151,880 SDR = " : "") + inr(tier)];
        if (loss > 0) lines.push(loss > tier ? "Your proven loss " + inr(loss) + " exceeds the first tier: the excess is payable unless the airline proves it was not negligent" : "Your proven loss: " + inr(loss));
        return { amount: amt, lines: lines,
          notes: ["Up to the first tier the airline is liable for any accident on board or while boarding or leaving the aircraft, whatever the cause. Above it there is no upper limit: the airline escapes only by proving the damage was not caused by its negligence.", "This is compensation for proven damages, not a fixed payout; any ex gratia announced by the airline is usually counted towards it.", "Claims must be brought within two years.", intl ? "International limits are revised every five years; the current figure applies from 28 December 2024." : "The ₹20 lakh domestic figure dates from 2014 and has not been revised since, as far as we could find."],
          letter: { subject: "Claim for compensation — Rule 17 and Rule 21, Carriage by Air Act 1972", facts: ["Passenger [name] was " + "killed / injured" + " on flight [number] on [date].", "The proven loss is " + inr(amt) + " (documents enclosed)."], ask: "Please pay compensation of " + inr(amt) + " within 30 days, and any advance payment due for immediate needs." } };
      }
    }
  );
  CONSUMER_SECTORS.push("Post & courier");

  /* ================= version 3.2: rail refunds, cheque collection ================= */
  ESC.rail = ["File the TDR (Ticket Deposit Receipt) on the IRCTC website or app for an e-ticket, or surrender a counter ticket at the station.", "If the refund is refused or late, complain on RailMadad.", "Then go to the consumer commission."];
  esc("rail", "RailMadad / the Chief Commercial Manager of the zonal railway", 30);
  RULES.push(
    {
      id: "train-late", sector: "Rail travel", regulator: "Railways",
      title: "Train ran more than 3 hours late, so I did not travel",
      blurb: "Full fare back, with no cancellation charge",
      source: { name: "Railway Passengers (Cancellation of Ticket and Refund of Fare) Rules, 2015 (G.S.R. 836(E), 4 November 2015), Rule 13", url: "https://future.indiankanoon.org/doc/178452969/" },
      escalate: ESC.rail,
      fields: [
        { id: "fare", type: "number", label: "Total fare on the ticket (₹)", required: true },
        { id: "late", type: "number", label: "Hours the train was late at your boarding station", required: true },
        { id: "kind", type: "select", label: "Ticket", options: [{ value: "e", label: "E-ticket (IRCTC website or app)" }, { value: "c", label: "Counter ticket (reserved)" }] },
        { id: "intime", type: "check", label: "I filed the TDR before the train actually left (e-ticket) / surrendered the ticket within 3 hours of its actual departure (counter)" },
        { id: "none", type: "check", label: "No passenger on the ticket travelled" }
      ],
      compute: function (v) {
        var f = num(v.fare), h = num(v.late);
        if (!(f > 0)) return { error: "Enter the fare." };
        if (!(h >= 0)) return { error: "Enter the hours of delay." };
        var lines = [], notes = ["Applies to reserved, RAC and wait-listed tickets, including Tatkal.", "If you miss a connecting train because the first train ran late, the untravelled part is refunded too (Rule 13(3)) — file a TDR within 3 hours of arrival."];
        if (h <= 3) return { amount: 0, lines: ["The train was " + h + " hours late. The full refund needs a delay of more than 3 hours at your boarding station."], notes: ["Ordinary cancellation charges apply instead."] };
        if (!v.intime || !v.none) {
          lines.push("Delay of " + h + " hours qualifies, but:");
          if (!v.none) lines.push("the full refund applies only when no passenger on the ticket travelled;");
          if (!v.intime) lines.push(v.kind === "c" ? "the ticket had to be surrendered within 3 hours of the actual departure." : "the TDR had to be filed before the train actually left.");
          return { amount: 0, lines: lines, notes: notes };
        }
        return { amount: f, lines: ["Train late by " + h + " hours (more than 3) and nobody travelled: full refund of " + inr(f) + ", with no cancellation charge or clerkage."], notes: notes,
          letter: { subject: "Full refund — train late by more than three hours, Rule 13 of the Railway Refund Rules 2015", facts: ["PNR [number], train [number] on [date], ran " + h + " hours late at my boarding station.", "None of us travelled, and the " + (v.kind === "c" ? "ticket was surrendered within 3 hours of departure" : "TDR was filed before the actual departure") + "."], ask: "Please refund the full fare of " + inr(f) + "." } };
      }
    },
    {
      id: "cheque-delay", sector: "Banking & payments", regulator: "RBI",
      title: "Bank took too long to credit a cheque",
      blurb: "Interest for the days of delay at the rate in the bank's policy",
      source: { name: "RBI circulars on Cheque Collection Policy (DPSS.CO.CHD.No.284/03.06.03/2012-13, 13 Aug 2012 for local cheques; DBOD circular of 24 Nov 2008 for outstation cheques) and RBI FAQ on collection of instruments", url: "https://rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=7502" },
      escalate: ESC.rbi,
      fields: [
        { id: "kind", type: "select", label: "Cheque", options: [{ value: "local", label: "Local cheque" }, { value: "out", label: "Outstation cheque" }] },
        { id: "amount", type: "number", label: "Cheque amount (₹)", required: true },
        { id: "days", type: "number", label: "Days of delay beyond the period in your bank's cheque collection policy", required: true },
        { id: "rate", type: "number", label: "Rate % a year: the rate in the bank's policy; if none — savings rate (local) or fixed-deposit rate for that period (outstation)", required: true },
        { id: "abn", showIf: function (v) { return v.kind === "out"; }, type: "check", label: "The delay was abnormal and caused by the branch" }
      ],
      compute: function (v) {
        var a = num(v.amount), d = num(v.days), r = num(v.rate);
        if (!(a > 0)) return { error: "Enter the cheque amount." };
        if (!(d > 0)) return { error: "Enter the days of delay." };
        if (!(r > 0)) return { error: "Enter the rate." };
        var extra = v.kind === "out" && v.abn ? 2 : 0, rr = r + extra, i = round2(a * rr / 100 * d / 365);
        return { amount: i, lateDays: d,
          lines: ["Rate: " + r + "%" + (extra ? " + 2% for abnormal delay = " + rr + "%" : ""), inr(a) + " × " + rr + "% × " + d + "/365 = " + inr(i)],
          notes: ["Your bank's Cheque Collection Policy (on its website) states the collection period and the compensation rate; that rate applies first.", "Compensation should be paid without your having to ask for it.", "If the cheque is lost in transit or clearing, the bank must tell you at once and pay for obtaining a duplicate, with interest for the reasonable delay."],
          letter: { subject: "Compensation for delayed credit of " + (v.kind === "out" ? "outstation" : "local") + " cheque", facts: ["I deposited cheque number [number] for " + inr(a) + " on [date].", "It was credited " + d + " day(s) after the period stated in your Cheque Collection Policy."], ask: "Please pay compensation of " + inr(i) + " at " + rr + "% a year for the delay." } };
      }
    }
  );
  CONSUMER_SECTORS.push("Rail travel");

  /* ---------------- caveats added after the source re-check of 7 December 2026 ---------------- */
  var RECHECK = "Re-check of 7 Dec 2026: ";
  var CAVEAT = {
    "property-documents": "The ₹5,000 a day applies where the delay is the lender's fault. It covers loans where release fell due on or after 1 December 2023.",
    "deceased-claim": "The interest and the ₹5,000 a day apply to delay that is the bank's fault. Banks had until 31 March 2026 to implement these Directions; Bank Rate + 4% is the minimum.",
    "gst-refund": "6% is the ceiling notified under Section 56. The 9% rate applies only where the refund arises from an order that has become final, and the 60 days then run from the application made after that order.",
    "income-tax-refund": "No interest is due where the refund is less than 10% of the tax determined. Other kinds of refund have different start dates under Section 437.",
    "epf-claim": "The rule says penal interest 'may be charged', and only where the delay is without sufficient cause. Under the EPF framework notified in 2026, eligible PF withdrawals are to be settled in 3 days; the 12% still runs for delay beyond 20 days.",
    "msme-payment": RECHECK + "the interest formula and the 45-day limit were confirmed on the official page; the 15-day period where there is no written agreement (Section 15) was not shown there.",
    "telecom-outage": "The linked 2026 amendment extends the rebate to wireline broadband and takes effect on 1 January 2027."
  };
  RULES.forEach(function (r) {
    if (!CAVEAT[r.id]) return;
    var inner = r.compute;
    r.compute = function (v) {
      var res = inner(v);
      if (!res || res.error) return res;
      var c = CAVEAT[r.id];
      if (c) res.notes = (res.notes || []).concat([c]);
      return res;
    };
  });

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
    consumerForum: consumerForum,
    buildConsumerComplaint: buildConsumerComplaint,
    isConsumer: isConsumer,
    _util: { monthsOrPart: monthsOrPart, D: D, iso: iso, fmt: fmt, addDays: addDays, diffDays: diffDays, addWorkingDays: addWorkingDays, parseHolidays: parseHolidays, inr: inr, today: today }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.Compensify = API;
})(this);
