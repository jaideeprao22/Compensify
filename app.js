/*!
 * Compensify — user interface
 * Copyright (c) 2026 Dr. Jaideep Rao M. — MIT License
 */
(function () {
  "use strict";
  var C = window.Compensify;
  var U = C._util;
  var lang = "en";
  try { lang = localStorage.getItem("compensify-lang") || "en"; } catch (e) {}
  lang = "en";
  var current = null;
  var values = {};

  var T = {
    en: {
      badge: "Free · No sign-up · Nothing leaves your device · MIT License",
      tagline: "India's first open-source, cross-sector compensation checker",
      intro: "When a bank, insurer, fund house, airline, builder or telecom company misses a deadline or breaks a rule set by its regulator, it owes you money. Pick what happened, enter your dates, and Compensify works out the amount under the exact rule — with a ready complaint letter.",
      pick: "What went wrong?",
      back: "← All checks",
      check: "Your details",
      result: "What you are owed",
      owed: "owed to you",
      nothing: "Nothing owed yet",
      days_ext: "days of extra validity",
      fill: "Fill in the required details to see the amount.",
      how: "How it is worked out",
      notes: "Good to know",
      rule: "The rule",
      open: "Open the official source",
      steps: "How to claim it",
      letter: "Your complaint letter",
      copy: "Copy letter",
      copied: "Copied",
      edit: "Fill in the parts in [square brackets] before sending.",
      verified: "Rules checked against official sources on",
      disclaimer: "Compensify gives information, not legal advice. Rules change; always read the linked source before you claim.",
      released: "First released 6 December 2026",
      license: "Open source under the MIT License",
      source_code: "Source code",
      rulebook: "Open rulebook (JSON)",
      wiz: "Find what I am owed",
      wiz_help: "Tick everything that has happened to you or your family. The matching checks appear below.",
      wiz_clear: "Show all checks",
      stage3: "Last step: consumer commission",
      paid: "Amount you paid for the product or service (₹)",
      fee: "Filing fee",
      nil: "nil",
      letter3: "Your consumer complaint draft",
      copy3: "Copy complaint",
      bulk: "Many invoices at once",
      bulk_help: "One invoice per line: amount, date accepted, date paid (or blank), credit days (or blank). Dates as YYYY-MM-DD.",
      bulk_go: "Add them up",
      bulk_total: "Total interest owed on",
      invoices: "invoice(s)",
      late: "days late",
      due: "Deadline",
      search: "Search: bank, flight, PF, insurance, electricity…",
      none: "No check matches that search.",
      mine: "My saved claims",
      save: "Save this claim on this device",
      saved: "Saved",
      remove: "Remove",
      plan: "If they do not pay: next step",
      sent: "Date you sent the complaint",
      esc_from: "You can escalate from",
      esc_to: "Escalate to",
      esc_now: "The waiting period is over. You can escalate today.",
      firm: "This waiting period is set by the regulator.",
      soft: "This is a reasonable waiting period; no fixed period is prescribed.",
      letter2: "Your escalation letter",
      copy2: "Copy escalation letter",
      ics: "Add reminder to my calendar",
      lang_note: ""
    }
  };
  function t(k) { return (T[lang] && T[lang][k]) || T.en[k] || ""; }
  var I = window.CompensifyI18N || {};
  function dict(r) { return (I[lang] && I[lang].rules[r.id]) || {}; }
  function sectorName(r) { return (I[lang] && I[lang].sectors[r.sector]) || r.sector; }
  function title(r) { return dict(r).t || r.title; }
  function blurb(r) { return dict(r).b || r.blurb; }
  function flabel(r, f) { return (dict(r).f || {})[f.id] || f.label; }
  function olabel(r, f, o) { return (((dict(r).o || {})[f.id]) || {})[o.value] || o.label; }
  var pending = null, query = "", picked = {};
  var WIZ = [
    ["Money left my account but the payment or cash failed, or a bank transfer or cheque arrived late", ["failed-payment", "neft-delay", "cheque-delay"]],
    ["Money was taken from my account or card by fraud", ["unauthorised-txn"]],
    ["I repaid a loan, closed a credit card, or found a mistake in my credit report", ["property-documents", "card-closure", "credit-report"]],
    ["A family member died and the bank was slow, or locker contents were lost", ["deceased-claim", "locker-loss"]],
    ["An insurance claim or maturity amount was paid late", ["insurance-claim"]],
    ["A mutual fund, IPO or dividend payment came late", ["mf-redemption", "ipo-unblock", "dividend"]],
    ["A flight was cancelled or overbooked, or my baggage was lost or damaged", ["flight", "baggage"]],
    ["A builder gave my flat or plot late", ["rera-possession"]],
    ["A tax refund came late", ["income-tax-refund", "gst-refund"]],
    ["I left a job or retired: PF, gratuity or pension", ["epf-claim", "gratuity-amount", "gratuity", "pension-delay"]],
    ["Someone was hurt or killed on the road, on the railway, at work, on a flight or in an LPG fire", ["road-accident", "rail-accident", "work-injury", "air-accident", "lpg-accident"]],
    ["A long power cut, or my mobile network was down for days", ["electricity", "telecom-outage"]],
    ["A buyer paid my small business late", ["msme-payment"]],
    ["I withdrew from a college and they kept my fees", ["fee-refund"]],
    ["My bank collapsed or was put under RBI restrictions", ["deposit-insurance"]],
    ["I am a farmer: crop insurance or sugarcane payment came late", ["crop-insurance", "cane-dues"]],
    ["I was laid off permanently (retrenched)", ["retrenchment", "gratuity-amount"]],
    ["A Speed Post or registered letter was late, lost or damaged", ["speed-post"]],
    ["A train ran very late, or a cheque took too long to clear", ["train-late", "cheque-delay"]]
  ];
  function wizIds() { var ids = {}, any = false; WIZ.forEach(function (w, i) { if (picked[i]) { any = true; w[1].forEach(function (id) { ids[id] = 1; }); } }); return any ? ids : null; }
  function renderWiz() {
    var box = $("wizlist"); box.innerHTML = "";
    WIZ.forEach(function (w, i) {
      var cb = el("input", { type: "checkbox", id: "wz" + i }); cb.checked = !!picked[i];
      cb.addEventListener("change", function () { picked[i] = cb.checked; renderHome(); });
      box.appendChild(el("div", { class: "field fcheck" }, [cb, el("label", { class: "lab check", for: "wz" + i, text: w[0] })]));
    });
  }
  function loadClaims() { try { return JSON.parse(localStorage.getItem("compensify-claims") || "[]"); } catch (e) { return []; } }
  function storeClaims(c) { try { localStorage.setItem("compensify-claims", JSON.stringify(c)); return true; } catch (e) { return false; } }
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }

  /* ---------------- home grid ---------------- */
  function renderHome() {
    current = null;
    $("detail").hidden = true;
    $("home").hidden = false;
    document.body.classList.remove("indetail");
    var grid = $("grid");
    grid.innerHTML = "";
    var groups = {};
    var order = [];
    var q = query.trim().toLowerCase();
    var wz = wizIds();
    $("wizclear").hidden = !wz;
    var list = C.RULES.filter(function (r) {
      if (wz && !wz[r.id]) return false;
      if (!q) return true;
      return [r.title, r.blurb, r.sector, r.regulator, title(r), blurb(r), sectorName(r)].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    $("nomatch").hidden = list.length > 0;
    renderClaims();
    list.forEach(function (r) {
      if (!groups[r.sector]) { groups[r.sector] = []; order.push(r.sector); }
      groups[r.sector].push(r);
    });
    order.forEach(function (s) {
      var first = groups[s][0];
      grid.appendChild(el("h3", { class: "sector", text: sectorName(first) }));
      var row = el("div", { class: "cards" });
      groups[s].forEach(function (r) {
        row.appendChild(el("button", { class: "card", type: "button", onclick: function () { location.hash = r.id; } }, [
          el("span", { class: "reg", text: r.regulator }),
          el("span", { class: "ctitle", text: title(r) }),
          el("span", { class: "cblurb", text: blurb(r) })
        ]));
      });
      grid.appendChild(row);
    });
  }

  function renderClaims() {
    var box = $("claims"), c = loadClaims();
    box.innerHTML = "";
    box.hidden = !c.length;
    if (!c.length) return;
    box.appendChild(el("h3", { class: "sector", text: t("mine") }));
    c.forEach(function (x, i) {
      var r = C.RULES.filter(function (y) { return y.id === x.rule; })[0];
      if (!r) return;
      box.appendChild(el("div", { class: "claim" }, [
        el("button", { class: "clink", type: "button", onclick: function () { pending = x; if (location.hash === "#" + r.id) route(); else location.hash = r.id; } }, [
          el("b", { text: x.amount ? U.inr(x.amount) : "—" }), el("span", { text: " · " + title(r) })
        ]),
        el("button", { class: "cdel", type: "button", "aria-label": t("remove"), text: "✕", onclick: function () { var k = loadClaims(); k.splice(i, 1); storeClaims(k); renderClaims(); } })
      ]));
    });
  }

  /* ---------------- detail page ---------------- */
  function renderDetail(rule) {
    current = rule;
    values = {};
    rule.fields.forEach(function (f) {
      if (f.type === "select") values[f.id] = f.options[0].value;
      else if (f.type === "check") values[f.id] = false;
      else values[f.id] = f.default || "";
    });
    var sentDate = "";
    if (pending && pending.rule === rule.id) { Object.keys(pending.values || {}).forEach(function (k) { values[k] = pending.values[k]; }); sentDate = pending.sent || ""; }
    pending = null;
    $("sent").value = sentDate;
    $("home").hidden = true;
    $("detail").hidden = false;
    document.body.classList.add("indetail");
    $("d-reg").textContent = rule.regulator + " · " + sectorName(rule);
    $("d-title").textContent = title(rule);
    $("d-blurb").textContent = blurb(rule);
    var form = $("form");
    form.innerHTML = "";
    rule.fields.forEach(function (f) {
      var id = "f-" + f.id;
      var input;
      if (f.type === "select") {
        input = el("select", { id: id });
        f.options.forEach(function (o) { input.appendChild(el("option", { value: o.value, text: olabel(rule, f, o) })); });
      } else if (f.type === "check") {
        input = el("input", { id: id, type: "checkbox" });
      } else {
        input = el("input", { id: id, type: f.type === "number" ? "number" : f.type === "date" ? "date" : "text", inputmode: f.type === "number" ? "decimal" : null });
        if (f.type === "number") { input.setAttribute("min", "0"); input.setAttribute("step", "any"); }
        if (values[f.id]) input.value = values[f.id];
        if (f.type === "text") input.setAttribute("placeholder", "2026-12-25, 2027-01-26");
      }
      if (input.getAttribute("inputmode") === "null") input.removeAttribute("inputmode");
      if (f.type === "select") input.value = values[f.id];
      if (f.type === "check") input.checked = !!values[f.id];
      var handler = function () {
        values[f.id] = f.type === "check" ? input.checked : input.value;
        update();
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
      var label = el("label", { for: id, class: f.type === "check" ? "lab check" : "lab" }, [flabel(rule, f) + (f.required ? " *" : "")]);
      var wrap = el("div", { class: "field" + (f.type === "check" ? " fcheck" : ""), "data-field": f.id }, f.type === "check" ? [input, label] : [label, input]);
      form.appendChild(wrap);
    });
    update();
    $("bulk").hidden = rule.id !== "msme-payment";
    $("bulkout").innerHTML = "";
    $("paid").value = "";
    window.scrollTo(0, 0);
  }

  function update() {
    var r = current;
    if (!r) return;
    r.fields.forEach(function (f) {
      if (!f.showIf) return;
      var box = document.querySelector('[data-field="' + f.id + '"]');
      if (box) box.hidden = !f.showIf(values);
    });
    var res;
    try { res = r.compute(values); } catch (e) { res = { error: "Please check the dates and numbers entered." }; }
    var out = $("result");
    out.innerHTML = "";
    if (!res || res.error) {
      out.appendChild(el("p", { class: "muted", text: t("fill") }));
      if (res && res.error && anyFilled()) out.appendChild(el("p", { class: "err", text: res.error }));
      $("letterbox").hidden = true;
      renderSource(r);
      lastRes = null;
      return;
    }
    lastRes = res;
    var big;
    if (res.unitDays) big = el("div", { class: "big" }, [el("span", { class: "amt", text: String(res.unitDays) }), el("span", { class: "unit", text: t("days_ext") })]);
    else if (res.amount > 0) big = el("div", { class: "big" }, [el("span", { class: "amt", text: U.inr(res.amount) }), el("span", { class: "unit", text: t("owed") + (res.pending ? " — " + "and growing" : "") })]);
    else big = el("div", { class: "big zero" }, [el("span", { class: "amt", text: res.info ? "—" : "₹0" }), el("span", { class: "unit", text: t("nothing") })]);
    out.appendChild(big);
    if (res.lateDays > 0) out.appendChild(el("p", { class: "pill", text: res.lateDays + " " + t("late") + (res.due ? " · " + t("due") + ": " + U.fmt(res.due) : "") }));
    out.appendChild(el("h4", { text: t("how") }));
    out.appendChild(el("ul", { class: "lines" }, res.lines.map(function (x) { return el("li", { text: x }); })));
    if (res.notes && res.notes.length) {
      out.appendChild(el("h4", { text: t("notes") }));
      out.appendChild(el("ul", { class: "notes" }, res.notes.map(function (x) { return el("li", { text: x }); })));
    }
    out.appendChild(el("h4", { text: t("steps") }));
    out.appendChild(el("ol", { class: "steps" }, r.escalate.map(function (x) { return el("li", { text: x }); })));
    renderSource(r, res);
    var letter = C.buildLetter(r, res);
    if (letter && (res.amount > 0 || res.unitDays)) {
      $("letterbox").hidden = false;
      $("letter").value = letter;
      $("save").textContent = t("save");
      plan();
    } else {
      $("letterbox").hidden = true;
    }
  }
  function anyFilled() {
    return current.fields.some(function (f) { return f.type !== "select" && f.type !== "check" && values[f.id] && values[f.id] !== f.default; });
  }
  var lastRes = null;
  function stage3() {
    var r = current, ok = r && lastRes && lastRes.amount > 0 && C.isConsumer(r);
    $("stage3").hidden = !ok;
    $("s3out").innerHTML = ""; $("s3letter").hidden = true;
    if (!ok) return;
    var f = C.consumerForum($("paid").value);
    if (!f) return;
    $("s3out").appendChild(el("p", { class: "pill", text: f.forum + " · " + t("fee") + ": " + (f.fee ? U.inr(f.fee) : t("nil")) }));
    $("s3out").appendChild(el("p", { class: "hint", text: f.source + "." }));
    $("letter3").value = C.buildConsumerComplaint(r, lastRes, $("paid").value);
    $("s3letter").hidden = false;
  }
  function bulk() {
    var r = current, out = $("bulkout"); out.innerHTML = "";
    if (!r) return;
    var total = 0, n = 0, bad = [];
    $("bulkin").value.split(/\n/).forEach(function (line, i) {
      if (!line.trim()) return;
      var p = line.split(/[,;\t]/).map(function (x) { return x.trim(); });
      var res; try { res = r.compute({ amount: p[0], accepted: p[1], paid: p[2] || "", terms: p[3] || "", rate: values.rate }); } catch (e) { res = { error: 1 }; }
      if (!res || res.error) { bad.push(i + 1); return; }
      n++; total += res.amount || 0;
    });
    out.appendChild(el("p", { class: "pill", text: t("bulk_total") + " " + n + " " + t("invoices") + ": " + U.inr(total) }));
    if (bad.length) out.appendChild(el("p", { class: "err", text: "Could not read line(s): " + bad.join(", ") }));
  }
  function plan() {
    var r = current, sent = $("sent").value, box = $("planout");
    box.innerHTML = "";
    $("stage2").hidden = true;
    stage3();
    if (!r || !lastRes || !sent) return;
    var d = C.escalationDate(r, sent);
    if (!d) return;
    var over = d <= U.today();
    box.appendChild(el("p", { class: "pill", text: t("esc_from") + ": " + U.fmt(d) }));
    box.appendChild(el("p", { class: "hint", text: t("esc_to") + ": " + (r.escalate.to || "") + ". " + (r.escalate.firm ? t("firm") : t("soft")) + (over ? " " + t("esc_now") : "") }));
    $("letter2").value = C.buildEscalation(r, lastRes, sent);
    $("stage2").hidden = false;
  }
  function renderSource(r, res) {
    if (res && res.source) r = { source: res.source };
    var s = $("source");
    s.innerHTML = "";
    s.appendChild(el("h4", { text: t("rule") }));
    s.appendChild(el("p", { text: r.source.name }));
    s.appendChild(el("a", { href: r.source.url, target: "_blank", rel: "noopener", text: t("open") + " ↗" }));
  }

  /* ---------------- language + chrome ---------------- */
  function applyLang() {
    document.documentElement.lang = lang;
    $("q").setAttribute("placeholder", t("search"));
    document.querySelectorAll("[data-t]").forEach(function (n) { n.textContent = t(n.getAttribute("data-t")); });
    $("langnote").textContent = t("lang_note");
    $("langnote").hidden = !t("lang_note");
    $("verified-date").textContent = U.fmt(U.D(C.RULEBOOK_VERIFIED));
    route();
  }
  function setLang(l) {
    lang = l;
    try { localStorage.setItem("compensify-lang", l); } catch (e) {}
    applyLang();
  }
  function route() {
    var id = (location.hash || "").replace("#", "");
    var r = C.RULES.filter(function (x) { return x.id === id; })[0];
    if (r) renderDetail(r); else renderHome();
  }

  function copyFrom(ta, btn, key) {
    var done = function () { btn.textContent = t("copied"); setTimeout(function () { btn.textContent = t(key); }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); document.execCommand("copy"); done(); });
    else { ta.select(); document.execCommand("copy"); done(); }
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("wizbtn").addEventListener("click", function () { $("wiz").hidden = !$("wiz").hidden; });
    $("wizclear").addEventListener("click", function () { picked = {}; renderWiz(); renderHome(); });
    $("paid").addEventListener("input", stage3);
    $("copy3").addEventListener("click", function () { copyFrom($("letter3"), $("copy3"), "copy3"); });
    $("bulkgo").addEventListener("click", bulk);
    renderWiz();
    $("q").addEventListener("input", function () { query = $("q").value; if (!current) renderHome(); });
    $("sent").addEventListener("input", plan);
    $("sent").addEventListener("change", plan);
    $("save").addEventListener("click", function () {
      if (!current || !lastRes) return;
      var c = loadClaims();
      c.unshift({ rule: current.id, values: values, amount: lastRes.amount || 0, sent: $("sent").value, at: U.iso(U.today()) });
      if (storeClaims(c.slice(0, 30))) $("save").textContent = t("saved") + " ✓";
    });
    $("copy2").addEventListener("click", function () { copyFrom($("letter2"), $("copy2"), "copy2"); });
    $("ics").addEventListener("click", function () {
      if (!current || !$("sent").value) return;
      var blob = new Blob([C.buildICS(current, $("sent").value)], { type: "text/calendar" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "compensify-reminder.ics";
      document.body.appendChild(a); a.click(); a.remove();
    });
    $("back").addEventListener("click", function () { location.hash = ""; });
    $("copy").addEventListener("click", function () { copyFrom($("letter"), $("copy"), "copy"); });
    window.addEventListener("hashchange", route);
    applyLang();
  });
})();
