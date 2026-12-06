/* Writes rules.json: the open rulebook (one entry per check) for reuse and citation. MIT License. */
var C = require("../rules.js"), fs = require("fs"), path = require("path");
var out = { name: "Compensify rulebook", license: "MIT", author: "Dr. Jaideep Rao M.", verified: C.RULEBOOK_VERIFIED, count: C.RULES.length,
  rules: C.RULES.map(function (r) { return { id: r.id, sector: r.sector, title: r.title, summary: r.blurb, authority: r.regulator, source: r.source.name, source_url: r.source.url, escalate_to: r.escalate.to || null, escalate_after_days: r.escalate.wait || null,
    inputs: r.fields.map(function (f) { return { id: f.id, type: f.type, label: f.label }; }) }; }) };
fs.writeFileSync(path.join(__dirname, "..", "rules.json"), JSON.stringify(out, null, 1) + "\n");
console.log("rules.json: " + out.count + " rules");
