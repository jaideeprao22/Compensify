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
  var current = null;
  var values = {};

  var T = {
    en: {
      badge: "Free · No sign-up · Nothing leaves your device · MIT License",
      tagline: "India's first open-source, cross-sector delay-compensation checker",
      intro: "When a bank, insurer, fund house, airline, builder or telecom company misses a deadline set by its regulator, it owes you money. Pick what happened, enter your dates, and Compensify works out the amount under the exact rule — with a ready complaint letter.",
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
      late: "days late",
      due: "Deadline",
      lang_note: ""
    },
    te: {
      badge: "ఉచితం · సైన్-అప్ అవసరం లేదు · మీ వివరాలు మీ ఫోన్‌లోనే · MIT License",
      tagline: "భారతదేశపు మొదటి ఓపెన్-సోర్స్, అన్ని రంగాల ఆలస్య-పరిహార చెకర్",
      intro: "బ్యాంకు, బీమా సంస్థ, ఫండ్ హౌస్, విమాన సంస్థ, బిల్డర్ లేదా టెలికాం సంస్థ నియంత్రణ సంస్థ నిర్ణయించిన గడువు దాటితే, మీకు డబ్బు చెల్లించాలి. ఏమి జరిగిందో ఎంచుకోండి, తేదీలు నమోదు చేయండి — Compensify ఖచ్చితమైన నియమం ప్రకారం మొత్తాన్ని లెక్కించి, ఫిర్యాదు లేఖను సిద్ధం చేస్తుంది.",
      pick: "ఏమి తప్పు జరిగింది?",
      back: "← అన్ని చెక్‌లు",
      check: "మీ వివరాలు",
      result: "మీకు రావలసినది",
      owed: "మీకు రావాలి",
      nothing: "ఇంకా ఏమీ రావలసి లేదు",
      days_ext: "రోజుల అదనపు వ్యాలిడిటీ",
      fill: "మొత్తం చూడటానికి అవసరమైన వివరాలు నింపండి.",
      how: "ఎలా లెక్కించాము",
      notes: "తెలుసుకోవలసినవి",
      rule: "నియమం",
      open: "అధికారిక మూలాన్ని తెరవండి",
      steps: "ఎలా క్లెయిమ్ చేయాలి",
      letter: "మీ ఫిర్యాదు లేఖ",
      copy: "లేఖను కాపీ చేయండి",
      copied: "కాపీ అయింది",
      edit: "పంపే ముందు [చతురస్ర బ్రాకెట్ల] లోని భాగాలు నింపండి.",
      verified: "అధికారిక మూలాలతో నియమాలు తనిఖీ చేసిన తేదీ",
      disclaimer: "Compensify సమాచారం మాత్రమే ఇస్తుంది, న్యాయ సలహా కాదు. నియమాలు మారవచ్చు; క్లెయిమ్ చేసే ముందు లింక్ చేసిన మూలాన్ని చదవండి.",
      released: "మొదటి విడుదల 6 డిసెంబర్ 2026",
      license: "MIT లైసెన్స్ కింద ఓపెన్ సోర్స్",
      source_code: "సోర్స్ కోడ్",
      late: "రోజులు ఆలస్యం",
      due: "గడువు",
      lang_note: "లెక్కింపు వివరాలు, నియమాలు మరియు ఫిర్యాదు లేఖ ఆంగ్లంలో ఉంటాయి — బ్యాంకులు, బీమా సంస్థలు ఆంగ్ల లేఖలను స్వీకరిస్తాయి."
    }
  };
  function t(k) { return (T[lang] && T[lang][k]) || T.en[k] || ""; }
  function L(obj, key) { return lang === "te" && obj[key + "_te"] ? obj[key + "_te"] : obj[key]; }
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
    C.RULES.forEach(function (r) {
      if (!groups[r.sector]) { groups[r.sector] = []; order.push(r.sector); }
      groups[r.sector].push(r);
    });
    order.forEach(function (s) {
      var first = groups[s][0];
      grid.appendChild(el("h3", { class: "sector", text: L(first, "sector") }));
      var row = el("div", { class: "cards" });
      groups[s].forEach(function (r) {
        row.appendChild(el("button", { class: "card", type: "button", onclick: function () { location.hash = r.id; } }, [
          el("span", { class: "reg", text: r.regulator }),
          el("span", { class: "ctitle", text: L(r, "title") }),
          el("span", { class: "cblurb", text: L(r, "blurb") })
        ]));
      });
      grid.appendChild(row);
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
    $("home").hidden = true;
    $("detail").hidden = false;
    document.body.classList.add("indetail");
    $("d-reg").textContent = rule.regulator + " · " + L(rule, "sector");
    $("d-title").textContent = L(rule, "title");
    $("d-blurb").textContent = L(rule, "blurb");
    var form = $("form");
    form.innerHTML = "";
    rule.fields.forEach(function (f) {
      var id = "f-" + f.id;
      var input;
      if (f.type === "select") {
        input = el("select", { id: id });
        f.options.forEach(function (o) { input.appendChild(el("option", { value: o.value, text: L(o, "label") })); });
      } else if (f.type === "check") {
        input = el("input", { id: id, type: "checkbox" });
      } else {
        input = el("input", { id: id, type: f.type === "number" ? "number" : f.type === "date" ? "date" : "text", inputmode: f.type === "number" ? "decimal" : null });
        if (f.type === "number") { input.setAttribute("min", "0"); input.setAttribute("step", "any"); }
        if (f.default) input.value = f.default;
        if (f.type === "text") input.setAttribute("placeholder", "2026-12-25, 2027-01-26");
      }
      if (input.getAttribute("inputmode") === "null") input.removeAttribute("inputmode");
      var handler = function () {
        values[f.id] = f.type === "check" ? input.checked : input.value;
        update();
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
      var label = el("label", { for: id, class: f.type === "check" ? "lab check" : "lab" }, [L(f, "label") + (f.required ? " *" : "")]);
      var wrap = el("div", { class: "field" + (f.type === "check" ? " fcheck" : ""), "data-field": f.id }, f.type === "check" ? [input, label] : [label, input]);
      form.appendChild(wrap);
    });
    update();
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
      return;
    }
    var big;
    if (res.unitDays) big = el("div", { class: "big" }, [el("span", { class: "amt", text: String(res.unitDays) }), el("span", { class: "unit", text: t("days_ext") })]);
    else if (res.amount > 0) big = el("div", { class: "big" }, [el("span", { class: "amt", text: U.inr(res.amount) }), el("span", { class: "unit", text: t("owed") + (res.pending ? " — " + (lang === "te" ? "ఇంకా పెరుగుతోంది" : "and growing") : "") })]);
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
    renderSource(r);
    var letter = C.buildLetter(r, res);
    if (letter && (res.amount > 0 || res.unitDays)) {
      $("letterbox").hidden = false;
      $("letter").value = letter;
    } else {
      $("letterbox").hidden = true;
    }
  }
  function anyFilled() {
    return current.fields.some(function (f) { return f.type !== "select" && f.type !== "check" && values[f.id] && values[f.id] !== f.default; });
  }
  function renderSource(r) {
    var s = $("source");
    s.innerHTML = "";
    s.appendChild(el("h4", { text: t("rule") }));
    s.appendChild(el("p", { text: r.source.name }));
    s.appendChild(el("a", { href: r.source.url, target: "_blank", rel: "noopener", text: t("open") + " ↗" }));
  }

  /* ---------------- language + chrome ---------------- */
  function applyLang() {
    document.documentElement.lang = lang === "te" ? "te" : "en";
    document.querySelectorAll("[data-t]").forEach(function (n) { n.textContent = t(n.getAttribute("data-t")); });
    $("lang-en").classList.toggle("on", lang === "en");
    $("lang-te").classList.toggle("on", lang === "te");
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

  document.addEventListener("DOMContentLoaded", function () {
    $("lang-en").addEventListener("click", function () { setLang("en"); });
    $("lang-te").addEventListener("click", function () { setLang("te"); });
    $("back").addEventListener("click", function () { location.hash = ""; });
    $("copy").addEventListener("click", function () {
      var ta = $("letter");
      var done = function () { $("copy").textContent = t("copied"); setTimeout(function () { $("copy").textContent = t("copy"); }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); document.execCommand("copy"); done(); });
      else { ta.select(); document.execCommand("copy"); done(); }
    });
    window.addEventListener("hashchange", route);
    applyLang();
  });
})();
