/*
 * ProteinLens Food - accuracy test tool (accuracy.js)
 * Author: Student 33799813, IS53013B Digital Venture Creation, Coursework 2
 *
 * Why this exists: my Coursework 1 feedback said I needed to test accuracy on
 * many more real products. This page lets me paste a list of barcodes and
 * compare two things for each product:
 *   - what MY engine finds from the ingredient text alone, and
 *   - the allergens that Open Food Facts volunteers have tagged.
 * Where they disagree, I check the real packet and record who was right.
 * Results are saved in this browser and can be copied out as a CSV for Excel.
 */
{
const E = window.PLEngine;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEY = "pl_accuracy";
let results = [];
try { results = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { results = []; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(results)); } catch (e) { /* storage unavailable */ } };
const NAME = Object.fromEntries(E.ALLERGENS.map((a) => [a.id, a.name.replace(" (cereals)", "")]));
const FIELDS = "code,product_name,product_name_en,brands,lang,ingredients_text,ingredients_text_en,allergens_tags,traces_tags,states_tags,last_modified_t";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs one product through the engine and compares it with the database tags.
function evaluate(code, p) {
  const ingredients = p.ingredients_text_en || p.ingredients_text || "";
  const ingredientsEnglish = !!p.ingredients_text_en || p.lang === "en";
  // Run the engine WITHOUT the database tags, so this measures my text
  // detection on its own (otherwise the tags would hide my mistakes).
  const text = E.analyse({ ingredients, allergensTags: [], tracesTags: [] });
  const withDb = E.analyse({ ingredients, allergensTags: p.allergens_tags || [], tracesTags: p.traces_tags || [] });
  const conf = E.confidence({ ingredients, ingredientsEnglish, lastModified: p.last_modified_t || 0, states: p.states_tags || [] });
  const eng = [], db = [], engMay = [], dbMay = [], hidden = [];
  for (const a of E.ALLERGENS) {
    const t = text.results[a.id], d = withDb.results[a.id];
    if (t.status === "contains" || t.status === "check") eng.push(a.id);
    if (t.status === "may") engMay.push(a.id);
    if (d.inDb) db.push(a.id);
    if (d.inDbTraces) dbMay.push(a.id);
    for (const h of [...t.hits, ...t.maybe]) if (h.hidden) hidden.push(h.term + "→" + NAME[a.id].toLowerCase());
  }
  return {
    code, name: p.product_name_en || p.product_name || "(no name)", brand: p.brands || "",
    hasText: !!ingredients.trim(), english: ingredientsEnglish, conf: conf.level,
    eng, db, engMay, dbMay, hidden: [...new Set(hidden)],
    both: eng.filter((x) => db.includes(x)), engOnly: eng.filter((x) => !db.includes(x)), dbOnly: db.filter((x) => !eng.includes(x)),
    verdict: results.find((r) => r.code === code)?.verdict || "", t: Date.now()
  };
}

// Looks up every barcode in the list, one at a time.
async function run() {
  const codes = [...new Set($("#codes").value.split(/[\s,;]+/).map((c) => c.replace(/\D/g, "")).filter(Boolean))];
  if (!codes.length) { $("#msg").textContent = "Paste at least one barcode."; return; }
  $("#run").disabled = true;
  let done = 0, skipped = [];
  for (const code of codes) {
    $("#msg").textContent = `Checking ${done + 1} of ${codes.length} (${code})…`;
    if (!E.validBarcode(code)) { skipped.push(code + " (invalid)"); done++; continue; }
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`);
      const j = await r.json();
      if (j.status !== 1 || !j.product) skipped.push(code + " (not found)");
      else { const row = evaluate(code, j.product); results = [row, ...results.filter((x) => x.code !== code)]; save(); render(); }
    } catch (e) { skipped.push(code + " (network error)"); }
    done++;
    await sleep(700); // wait between requests so I stay within Open Food Facts' rate limit (be a good API user)
  }
  $("#run").disabled = false;
  $("#msg").textContent = `Finished ${codes.length} barcode${codes.length > 1 ? "s" : ""}.` + (skipped.length ? " Skipped: " + skipped.join(", ") : "");
}

// Works out the summary numbers.
// Agreement = products/allergens where engine and database agree, divided by
// all the pairs where at least one of them found the allergen.
function stats() {
  const withText = results.filter((r) => r.hasText);
  const sum = (k) => withText.reduce((n, r) => n + r[k].length, 0);
  const both = sum("both"), eo = sum("engOnly"), dbo = sum("dbOnly");
  const pct = (a, b) => b ? Math.round((a / b) * 100) + "%" : "–";
  const checked = results.filter((r) => r.verdict && r.verdict !== "not");
  const agreeEngine = checked.filter((r) => r.verdict === "engine" || r.verdict === "both").length;
  return { n: results.length, withText: withText.length, both, eo, dbo, agreement: pct(both, both + eo + dbo),
    perfect: pct(withText.filter((r) => !r.engOnly.length && !r.dbOnly.length).length, withText.length),
    hidden: results.filter((r) => r.hidden.length).length, checked: checked.length, packRate: pct(agreeEngine, checked.length) };
}

// Draws the summary boxes and the results table.
function render() {
  const s = stats();
  $("#stats").innerHTML = [
    ["Products tested", s.n], ["With ingredient text", s.withText], ["Allergen agreement", s.agreement],
    ["Products in full agreement", s.perfect], ["Engine only / DB only", `${s.eo} / ${s.dbo}`],
    ["Products with hidden names", s.hidden], ["Checked against pack", s.checked], ["Engine right on pack", s.packRate]
  ].map(([k, v]) => `<div class="stat"><span class="mute">${esc(k)}</span><b>${esc(v)}</b></div>`).join("");
  const names = (a) => a.length ? a.map((x) => esc(NAME[x])).join(", ") : '<span class="mute">none</span>';
  $("#rows").innerHTML = results.length ? results.map((r, i) => `<tr>
    <td><b>${esc(r.name)}</b><br><span class="mute">${esc(r.brand)} · <a href="https://world.openfoodfacts.org/product/${esc(r.code)}" target="_blank" rel="noopener">${esc(r.code)}</a></span></td>
    <td>${esc(r.conf)}${r.english ? "" : '<br><span class="mute">not English</span>'}</td>
    <td>${r.hasText ? names(r.eng) + (r.engMay.length ? `<br><span class="mute">may: ${names(r.engMay)}</span>` : "") : '<span class="mute">no text</span>'}</td>
    <td>${names(r.db)}${r.dbMay.length ? `<br><span class="mute">traces: ${names(r.dbMay)}</span>` : ""}</td>
    <td>${!r.hasText ? '<span class="mute">n/a</span>' : !r.engOnly.length && !r.dbOnly.length ? '<span class="ok">Match</span>' :
      (r.engOnly.length ? `<span class="bad">Engine only: ${names(r.engOnly)}</span><br>` : "") + (r.dbOnly.length ? `<span class="bad">DB only: ${names(r.dbOnly)}</span>` : "")}</td>
    <td>${r.hidden.length ? esc(r.hidden.join(", ")) : '<span class="mute">–</span>'}</td>
    <td><select data-i="${i}" aria-label="Pack check for ${esc(r.name)}">
      ${[["", "Not checked"], ["both", "Both right"], ["engine", "Engine right"], ["db", "Database right"], ["neither", "Neither right"], ["not", "Pack unavailable"]].map(([v, l]) => `<option value="${v}" ${r.verdict === v ? "selected" : ""}>${l}</option>`).join("")}
    </select></td></tr>`).join("") : '<tr><td colspan="7" class="mute">No results yet.</td></tr>';
  document.querySelectorAll("select[data-i]").forEach((el) => el.onchange = () => { results[el.dataset.i].verdict = el.value; save(); render(); });
}

// Builds a CSV file (one row per product) so the results can go into Excel for the report.
function csv() {
  const head = ["barcode", "name", "brand", "confidence", "english", "has_text", "engine", "database", "engine_may", "database_traces", "both", "engine_only", "database_only", "hidden_names", "pack_check"];
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const j = (a) => a.join("; ");
  const lines = [head.join(","), ...results.map((r) => [r.code, r.name, r.brand, r.conf, r.english, r.hasText, j(r.eng), j(r.db), j(r.engMay), j(r.dbMay), j(r.both), j(r.engOnly), j(r.dbOnly), j(r.hidden), r.verdict].map(q).join(","))];
  return lines.join("\n");
}

$("#run").onclick = run;
$("#csv").onclick = async () => {
  try { await navigator.clipboard.writeText(csv()); $("#msg").textContent = "CSV copied. Paste it into Excel or Google Sheets."; }
  catch (e) { $("#codes").value = csv(); $("#msg").textContent = "Copy isn't available here, so the CSV is in the box above. Select all and copy it."; }
};
$("#clear").onclick = () => { if (results.length && $("#clear").dataset.sure !== "1") { $("#clear").dataset.sure = "1"; $("#clear").textContent = "Click again to clear"; return; } results = []; save(); render(); $("#clear").dataset.sure = ""; $("#clear").textContent = "Clear results"; };
render();
}
