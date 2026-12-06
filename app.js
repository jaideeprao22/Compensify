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
    },
    hi: {
      badge: "मुफ़्त · साइन-अप नहीं · आपकी जानकारी आपके फ़ोन में ही · MIT License",
      tagline: "भारत का पहला ओपन-सोर्स, सभी क्षेत्रों का मुआवज़ा चेकर",
      intro: "जब बैंक, बीमा कंपनी, फंड हाउस, एयरलाइन, बिल्डर या टेलीकॉम कंपनी नियामक की तय समय-सीमा चूकती है या नियम तोड़ती है, तो उसे आपको पैसा देना होता है। क्या हुआ चुनें, तारीखें भरें — Compensify सही नियम के अनुसार राशि निकालता है और शिकायत पत्र तैयार करता है।",
      pick: "क्या गलत हुआ?", back: "← सभी चेक", check: "आपका विवरण", result: "आपको क्या मिलना चाहिए",
      owed: "आपको मिलना है", nothing: "अभी कुछ देय नहीं", days_ext: "दिन की अतिरिक्त वैधता",
      fill: "राशि देखने के लिए ज़रूरी विवरण भरें।", how: "हिसाब कैसे लगाया", notes: "जानने योग्य", rule: "नियम",
      open: "आधिकारिक स्रोत खोलें", steps: "दावा कैसे करें", letter: "आपका शिकायत पत्र", copy: "पत्र कॉपी करें", copied: "कॉपी हो गया",
      edit: "भेजने से पहले [कोष्ठक] वाले हिस्से भरें।", verified: "आधिकारिक स्रोतों से नियम जाँचने की तारीख",
      disclaimer: "Compensify जानकारी देता है, कानूनी सलाह नहीं। नियम बदलते हैं; दावा करने से पहले दिया गया स्रोत ज़रूर पढ़ें।",
      released: "पहली रिलीज़ 6 दिसंबर 2026", license: "MIT License के तहत ओपन सोर्स", source_code: "सोर्स कोड",
      late: "दिन की देरी", due: "समय-सीमा",
      search: "खोजें: बैंक, उड़ान, PF, बीमा, बिजली…", none: "इस खोज से कोई चेक नहीं मिला।", mine: "मेरे सहेजे गए दावे",
      save: "यह दावा इस फ़ोन में सहेजें", saved: "सहेजा गया", remove: "हटाएँ",
      plan: "अगर वे भुगतान न करें: अगला कदम", sent: "शिकायत भेजने की तारीख", esc_from: "इस तारीख से ऊपर शिकायत कर सकते हैं",
      esc_to: "किसे शिकायत करें", esc_now: "इंतज़ार की अवधि पूरी हो गई। आज ही ऊपर शिकायत कर सकते हैं।",
      firm: "यह अवधि नियामक ने तय की है।", soft: "यह एक उचित अवधि है; कोई तय अवधि निर्धारित नहीं है।",
      letter2: "आपका एस्केलेशन पत्र", copy2: "एस्केलेशन पत्र कॉपी करें", ics: "मेरे कैलेंडर में रिमाइंडर जोड़ें",
      lang_note: "हिसाब का विवरण, नियम और शिकायत पत्र अंग्रेज़ी में रहते हैं — बैंक और बीमा कंपनियाँ अंग्रेज़ी पत्र स्वीकार करती हैं।"
    },
    te: {
      badge: "ఉచితం · సైన్-అప్ అవసరం లేదు · మీ వివరాలు మీ ఫోన్‌లోనే · MIT License",
      tagline: "భారతదేశపు మొదటి ఓపెన్-సోర్స్, అన్ని రంగాల పరిహార చెకర్",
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
      search: "వెతకండి: బ్యాంకు, విమానం, PF, బీమా, విద్యుత్…",
      none: "ఈ శోధనకు సరిపోయే చెక్ లేదు.",
      mine: "నేను సేవ్ చేసిన క్లెయిమ్‌లు",
      save: "ఈ క్లెయిమ్‌ను ఈ ఫోన్‌లో సేవ్ చేయండి",
      saved: "సేవ్ అయింది",
      remove: "తొలగించు",
      plan: "వారు చెల్లించకపోతే: తదుపరి అడుగు",
      sent: "మీరు ఫిర్యాదు పంపిన తేదీ",
      esc_from: "ఈ తేదీ నుండి పై స్థాయికి వెళ్లవచ్చు",
      esc_to: "ఎవరికి ఫిర్యాదు చేయాలి",
      esc_now: "వేచి ఉండే గడువు ముగిసింది. ఈ రోజే పై స్థాయికి వెళ్లవచ్చు.",
      firm: "ఈ గడువును నియంత్రణ సంస్థ నిర్ణయించింది.",
      soft: "ఇది సహేతుకమైన గడువు; నిర్ణీత గడువు ఏదీ లేదు.",
      letter2: "మీ ఎస్కలేషన్ లేఖ",
      copy2: "ఎస్కలేషన్ లేఖను కాపీ చేయండి",
      ics: "నా క్యాలెండర్‌లో రిమైండర్ చేర్చండి",
      lang_note: "లెక్కింపు వివరాలు, నియమాలు మరియు ఫిర్యాదు లేఖ ఆంగ్లంలో ఉంటాయి — బ్యాంకులు, బీమా సంస్థలు ఆంగ్ల లేఖలను స్వీకరిస్తాయి."
    }
  };
  function t(k) { return (T[lang] && T[lang][k]) || T.en[k] || ""; }
  var I = window.CompensifyI18N || {};
  function dict(r) { return (I[lang] && I[lang].rules[r.id]) || {}; }
  function sectorName(r) { if (lang === "te" && r.sector_te) return r.sector_te; return (I[lang] && I[lang].sectors[r.sector]) || r.sector; }
  function title(r) { return (lang === "te" && r.title_te) || dict(r).t || r.title; }
  function blurb(r) { return (lang === "te" && r.blurb_te) || dict(r).b || r.blurb; }
  function flabel(r, f) { return (lang === "te" && f.label_te) || (dict(r).f || {})[f.id] || f.label; }
  function olabel(r, f, o) { return (lang === "te" && o.label_te) || (((dict(r).o || {})[f.id]) || {})[o.value] || o.label; }
  var pending = null, query = "";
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
    var list = C.RULES.filter(function (r) {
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
    else if (res.amount > 0) big = el("div", { class: "big" }, [el("span", { class: "amt", text: U.inr(res.amount) }), el("span", { class: "unit", text: t("owed") + (res.pending ? " — " + (lang === "te" ? "ఇంకా పెరుగుతోంది" : lang === "hi" ? "और बढ़ रहा है" : "and growing") : "") })]);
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
  function plan() {
    var r = current, sent = $("sent").value, box = $("planout");
    box.innerHTML = "";
    $("stage2").hidden = true;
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
    $("lang-hi").classList.toggle("on", lang === "hi");
    $("q").setAttribute("placeholder", t("search"));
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

  function copyFrom(ta, btn, key) {
    var done = function () { btn.textContent = t("copied"); setTimeout(function () { btn.textContent = t(key); }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); document.execCommand("copy"); done(); });
    else { ta.select(); document.execCommand("copy"); done(); }
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("lang-en").addEventListener("click", function () { setLang("en"); });
    $("lang-te").addEventListener("click", function () { setLang("te"); });
    $("lang-hi").addEventListener("click", function () { setLang("hi"); });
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
