/*
 * ProteinLens Food - MVP app logic (app.js)
 * Author: Student 33799813, IS53013B Digital Venture Creation, Coursework 2
 *
 * This file runs the screens of the app: setting up your allergies, scanning,
 * showing the result, history and the About page. The actual allergen checking
 * is done in engine.js; this file handles everything the user sees.
 *
 * Design choices:
 *   - No framework (no React etc.). The app is small, and plain JavaScript keeps
 *     it fast on old phones and easy for me to understand and change.
 *   - No account and no server. The allergy profile and history are saved in
 *     localStorage, so health data never leaves the phone (UK GDPR).
 *   - Product data comes from Open Food Facts, a free open database (ODbL licence).
 */
{   // the whole file is wrapped in a block so my variables don't clash with the browser's own

// ----- Small helper functions used everywhere -----
const E = window.PLEngine;          // the allergen engine from engine.js
const $ = (s) => document.querySelector(s);   // short way to find an element on the page
const app = $("#app");
// Escapes text before putting it in the page. Product names come from a public
// database, so this stops anyone injecting HTML or scripts (XSS protection).
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Save and load data in the browser's localStorage. Wrapped in try/catch
// because some browsers (e.g. private mode) block storage.
const store = {
  get(k, d) { try { const v = localStorage.getItem("pl_" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("pl_" + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};

// ----- App state -----
let profile = store.get("profile", null);   // the user's chosen allergens (null = first visit)
let hist = store.get("history", []);          // recent scans, newest first
let current = null, scanner = null;           // the product on screen, and the camera scanner if running
const NAME = Object.fromEntries(E.ALLERGENS.map((a) => [a.id, a.name]));
const lower = (id) => NAME[id].replace(" (cereals)", "").toLowerCase();
// Turns ["milk","eggs","soya"] into "milk, eggs and soya" for readable sentences
const listJoin = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
// Screen-reader announcement: text put in the hidden aria-live area is read aloud
const announce = (t) => { $("#live").textContent = t; };
if (store.get("big", false)) document.documentElement.classList.add("big");

// Sample products: made-up examples so the app can be demonstrated without a
// network connection or a real packet. There is one for each type of result:
// contains, may contain, none found and no data.
const SAMPLES = {
  "sample-bar": { name: "Chocolate protein bar", brand: "Sample product", ingredients: "Milk chocolate (sugar, cocoa butter, whole milk powder, cocoa mass, emulsifier: soya lecithin), whey protein isolate, peanuts (15%), maltitol, rice crisps (rice flour, barley malt extract). May contain other nuts.", ingredientsEnglish: true, states: ["en:ingredients-completed"], lastModified: Date.now() / 1000 - 8e6 },
  "sample-sandwich": { name: "Chicken and mustard sandwich", brand: "Sample product", ingredients: "Wheat flour bread (wheat flour, water, yeast, salt), chicken (30%), mayonnaise (rapeseed oil, pasteurised egg yolk, vinegar), mustard seeds, lettuce. Made in a kitchen that also handles sesame.", ingredientsEnglish: true, states: ["en:ingredients-completed", "en:complete"], lastModified: Date.now() / 1000 - 2e6 },
  "sample-smoothie": { name: "Strawberry and coconut smoothie", brand: "Sample product", ingredients: "Apple juice (50%), banana puree, strawberry puree (13%), coconut water, coconut milk (5.5%), lemon juice.", ingredientsEnglish: true, states: [], lastModified: Date.now() / 1000 - 9e7 },
  "sample-nodata": { name: "Shortbread biscuits", brand: "Sample product", ingredients: "", ingredientsEnglish: false, states: [], lastModified: 0 }
};

// Icons for the result banner. Each result has an icon AND words, so the
// meaning never depends on colour alone (WCAG accessibility rule).
const ICON = {
  bad: '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 10v5M12 18v.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  warn: '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7v6M12 16.5v.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  info: '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
};

/* =========================================================================
   SCREENS
   Each "view" function draws one screen into the <main id="app"> element.
   ========================================================================= */

// Allergy profile screen. When first = true it is the welcome/onboarding
// screen shown on a first visit, with the "not medical advice" notice.
function profileView(first) {
  app.dataset.view = "profile";
  const sel = new Set(profile || []);
  app.innerHTML = `
    ${first ? `<h1>Choose your allergens</h1>
      <p>Scan a barcode to check ingredients for your allergens, including ones hidden under names like <i>whey</i> or <i>semolina</i>.</p>
      <p class="notice">ProteinLens gives information, not medical advice. It never tells you a product is safe. Always check the pack.</p>` : `<h1>My allergies</h1>`}
    <div class="card"><h2>Select allergens</h2>
      <p class="mute">The 14 allergens UK law requires labels to declare. Your choices stay on this device.</p>
      <div class="chips" role="group" aria-label="Allergens">${E.ALLERGENS.map((a) => `<button class="chip" type="button" data-a="${a.id}" aria-pressed="${sel.has(a.id)}">${esc(a.name)}</button>`).join("")}</div>
      <button class="pri full" id="save">${first ? "Continue to scan" : "Save"}</button>
      <p id="pmsg" class="mute" role="status"></p></div>
    <div class="card"><label style="display:flex;align-items:center;min-height:44px"><input type="checkbox" id="big" style="width:24px;height:24px;min-height:0;margin:0 10px 0 0;vertical-align:middle;accent-color:var(--brand)" ${document.documentElement.classList.contains("big") ? "checked" : ""}>Larger text</label></div>`;
  app.querySelectorAll(".chip").forEach((b) => b.onclick = () => {
    const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on);
    on ? sel.add(b.dataset.a) : sel.delete(b.dataset.a);
  });
  $("#big").onchange = (e) => { document.documentElement.classList.toggle("big", e.target.checked); store.set("big", e.target.checked); };
  $("#save").onclick = () => {
    if (!sel.size) { $("#pmsg").textContent = "Choose at least one allergen."; return; }
    profile = E.ALLERGENS.map((a) => a.id).filter((id) => sel.has(id)); store.set("profile", profile);
    if (first) { if (location.hash === "#scan") route(); else location.hash = "#scan"; } else { $("#pmsg").textContent = "Saved."; announce("Allergy profile saved"); }
  };
}

// Scan screen: camera button, manual barcode entry and sample products.
function scanView() {
  app.dataset.view = "scan";
  app.innerHTML = `
    <h1>Scan a product</h1>
    <div class="card"><div id="reader" hidden></div>
      <button class="pri full" id="cam">Scan barcode with camera</button>
      <p id="cmsg" class="mute" role="status" style="margin-top:8px"></p>
      <form id="f" style="margin-top:8px"><label for="code">Or type the barcode number</label>
        <div class="row"><input id="code" inputmode="numeric" autocomplete="off" placeholder="e.g. 5010003000131"><button class="pri" type="submit" style="flex:0 0 auto">Check</button></div></form></div>
    <div class="card"><h2>Try a sample</h2><p class="mute">Example products for testing.</p>
      <div class="row">${Object.entries(SAMPLES).map(([k, s]) => `<button data-s="${k}">${esc(s.name)}</button>`).join("")}</div></div>
    <p class="mute">Checking for: ${esc(listJoin(profile.map(lower)))}. <a href="#profile">Change</a></p>`;
  $("#cam").onclick = startCamera;
  $("#f").onsubmit = (e) => { e.preventDefault(); lookup($("#code").value.replace(/\D/g, "")); };
  app.querySelectorAll("[data-s]").forEach((b) => b.onclick = () => lookup(b.dataset.s));
}

// History screen: the last scans, so a user can re-check a product quickly.
function historyView() {
  app.dataset.view = "history";
  app.innerHTML = `<h1>History</h1>${hist.length ? `<div class="card"><ul class="hist">${hist.map((h, i) => `
    <li><button data-i="${i}"><span>${esc(h.name)}<br><span class="mute">${esc(new Date(h.t).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }))}</span></span>
    <span class="tag t-${h.v === "contains" ? "contains" : h.v === "none" ? "none" : "check"}">${esc(h.label)}</span></button></li>`).join("")}</ul></div>
    <button class="full" id="clr">Clear history</button>` : `<p class="card">No scans yet. Products you check will appear here.</p>`}`;
  app.querySelectorAll("[data-i]").forEach((b) => b.onclick = () => lookup(hist[b.dataset.i].code));
  const c = $("#clr"); if (c) c.onclick = () => { hist = []; store.set("history", hist); historyView(); };
}

// About screen: how it works, its limits, privacy and data source.
// Being open about what the app can't do is part of building trust.
function aboutView() {
  app.dataset.view = "about";
  app.innerHTML = `<h1>About ProteinLens</h1>
    <div class="card"><h2>How it works</h2><p>ProteinLens looks up the barcode in Open Food Facts, a free public database of food products. It then reads the ingredient list for the 14 UK allergens, using a dictionary of more than 150 names, including hidden ones such as whey (milk), albumen (egg), semolina (wheat) and E220 to E228 (sulphites). Warnings such as "may contain" are reported separately.</p></div>
    <div class="card"><h2>What it cannot do</h2><ul class="notes" style="color:inherit">
      <li>It cannot detect cross-contamination in kitchens, restaurants or cafés.</li>
      <li>Database entries are written by volunteers and can be wrong, incomplete or out of date.</li>
      <li>It never says a product is safe. Always check the pack, and ask your doctor about your own risk.</li></ul></div>
    <div class="card"><h2>Privacy</h2><p>No account and no tracking. Your allergy profile and history are stored only in this browser. The barcode is sent to Open Food Facts to look up the product.</p></div>
    <div class="card"><h2>Accuracy</h2><p>The detection engine passes 45 automated tests. You can test it on real products with the <a href="accuracy.html">accuracy test page</a>.</p>
      <p class="mute">Version 1.0. Product data from <a href="https://world.openfoodfacts.org">Open Food Facts</a>, available under the Open Database Licence.</p></div>`;
}

/* =========================================================================
   LOOKING UP A PRODUCT AND SHOWING THE RESULT
   ========================================================================= */

// Finds a product by barcode. Sample products are handled locally; real
// barcodes are checked for typos first, then fetched from Open Food Facts.
async function lookup(code) {
  stopCamera();
  if (!code) return;
  if (SAMPLES[code]) return showResult({ code, ...SAMPLES[code], allergensTags: [], tracesTags: [], sample: true });
  if (!E.validBarcode(code)) { app.insertAdjacentHTML("afterbegin", `<p class="card v-warn verdict" role="alert">That barcode number doesn't look right. Check the digits and try again.</p>`); return; }
  app.dataset.view = "loading"; location.hash = "#result";
  app.innerHTML = `<div class="spin" role="img" aria-label="Loading"></div><p class="mute" style="text-align:center">Looking up ${esc(code)}…</p>`;
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_en,brands,quantity,lang,ingredients_text,ingredients_text_en,allergens_tags,traces_tags,states_tags,last_modified_t,image_front_small_url`;
    const r = await fetch(url);
    const j = await r.json();
    if (j.status !== 1 || !j.product) return notFound(code);
    const p = j.product;
    showResult({ code, name: p.product_name_en || p.product_name || "Unnamed product", brand: p.brands || "", qty: p.quantity || "",
      ingredients: p.ingredients_text_en || p.ingredients_text || "", ingredientsEnglish: !!p.ingredients_text_en || p.lang === "en",
      allergensTags: p.allergens_tags || [], tracesTags: p.traces_tags || [], states: p.states_tags || [],
      lastModified: p.last_modified_t || 0, image: p.image_front_small_url || "" });
  } catch (e) {
    app.dataset.view = "result";
    app.innerHTML = `<div class="verdict v-warn" role="alert">${ICON.warn}<div><strong>Can't reach the product database</strong>Check your internet connection and try again, or try a sample product.</div></div><a class="btn pri full" href="#scan">Back to scan</a>`;
  }
}

// Shown when the barcode isn't in the database. It never guesses - it tells the
// user to read the label and invites them to add the product for others.
function notFound(code) {
  app.dataset.view = "result";
  app.innerHTML = `<div class="verdict v-warn" role="alert">${ICON.warn}<div><strong>Product not found</strong>Barcode ${esc(code)} isn't in Open Food Facts yet. Check the label yourself.</div></div>
    <p><a href="https://world.openfoodfacts.org/cgi/product.pl?type=add&code=${esc(code)}">Add this product to Open Food Facts</a> so it works for everyone next time.</p>
    <a class="btn pri full" href="#scan">Scan another product</a>`;
  addHistory({ code, name: "Unknown product " + code, v: "nodata", label: "Not found" });
}

// Highlights the matched allergen words inside the ingredient list.
// The text is escaped FIRST, then the <mark> tags are added, for safety.
function highlight(text, terms) {
  let h = esc(text.replace(/_/g, ""));
  const uniq = [...new Set(terms)].sort((a, b) => b.length - a.length).map((t) => esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!uniq.length) return h;
  return h.replace(new RegExp("(^|[^a-zà-ÿ])(" + uniq.join("|") + ")(?![a-zà-ÿ])", "gi"), "$1<mark>$2</mark>");
}

// The main result screen. The order is deliberate, from my CW1 research:
//   1. the verdict banner (the answer first)
//   2. "may contain" warning on its own card, so it isn't confused with "contains"
//   3. data confidence, so the user knows how far to trust it
//   4. the hidden names explained, then the details
// IMPORTANT: the best possible message is "None of your allergens found in the
// listed ingredients" in blue. The app never says "safe" and never shows green.
function showResult(p) {
  current = p; app.dataset.view = "result";
  const a = E.analyse(p), conf = E.confidence(p), R = a.results;
  const of = (st) => profile.filter((id) => R[id].status === st);
  const con = of("contains"), chk = of("check"), may = of("may");
  let cls, head, sub, v, label;
  if (con.length) { cls = "bad"; head = "Contains " + listJoin(con.map(lower)); sub = "Found in the ingredient list."; v = "contains"; label = "Contains " + con.length; }
  else if (!a.hasIngredients) { cls = "warn"; head = "No ingredient list available"; sub = "We can't check this product. Read the pack before eating."; v = "nodata"; label = "No data"; }
  else if (chk.length) { cls = "warn"; head = "Check the label for " + listJoin(chk.map(lower)); sub = "An ingredient may or may not contain it."; v = "check"; label = "Check"; }
  else if (may.length) { cls = "warn"; head = "May contain " + listJoin(may.map(lower)); sub = "Check the pack before eating."; v = "check"; label = "May contain"; }
  else { cls = "info"; head = "None of your allergens found in the listed ingredients"; sub = "This is not a guarantee the product is safe. Check the pack."; v = "none"; label = "None found"; }
  const hiddenRows = profile.flatMap((id) => [...R[id].hits, ...R[id].maybe].filter((h) => h.hidden || h.check).map((h) =>
    `<div class="hit"><b>${esc(h.term.charAt(0).toUpperCase() + h.term.slice(1))}</b> → ${esc(lower(id))} <span class="tag t-${h.check ? "check" : "contains"}">${h.check ? "Check" : "Contains"}</span><br><span class="mute">${esc(h.why)}</span></div>`));
  const dbOnly = profile.filter((id) => R[id].inDb && !R[id].hits.length);
  const others = E.ALLERGENS.map((x) => x.id).filter((id) => !profile.includes(id) && R[id].status !== "none");
  const terms = profile.flatMap((id) => [...R[id].hits, ...R[id].maybe, ...R[id].traces].map((h) => h.term));
  const lvl = { High: 3, Medium: 2, Low: 1 }[conf.level];
  const updated = p.lastModified ? new Date(p.lastModified * 1000).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : "unknown";
  location.hash = "#result";
  app.innerHTML = `
    <div class="prod">${p.image ? `<img src="${esc(p.image)}" alt="" onerror="this.remove()">` : ""}<div><h1 style="margin:0">${esc(p.name)}</h1><p class="mute" style="margin:0">${esc([p.brand, p.qty].filter(Boolean).join(" · "))}${p.sample ? "" : " · " + esc(p.code)}</p></div></div>
    <div class="verdict v-${cls}" role="alert">${ICON[cls]}<div><strong>${esc(head)}</strong>${esc(sub)}</div></div>
    ${may.length ? `<div class="card"><h2>May contain ${esc(listJoin(may.map(lower)))}</h2><p class="mute" style="margin:0">The label warns of possible traces. Check the pack before eating.</p></div>` : ""}
    <div class="card"><h2>Data confidence: ${esc(conf.level)}</h2><div class="conf l${lvl}" aria-hidden="true"><i></i><i></i><i></i></div>
      <ul class="notes">${conf.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>
    ${hiddenRows.length ? `<div class="card"><h2>Hidden allergen names</h2>${hiddenRows.join("")}</div>` : ""}
    ${dbOnly.length ? `<div class="card"><h2>Listed by the database</h2><p class="mute" style="margin:0">Open Food Facts lists ${esc(listJoin(dbOnly.map(lower)))} for this product, although we didn't find it in the ingredient text.</p></div>` : ""}
    <div class="card"><h2>Your allergens</h2><ul class="alist">${profile.map((id) => { const s = R[id].status; return `<li><span>${esc(NAME[id])}</span><span class="tag t-${s}">${{ contains: "Contains", check: "Check label", may: "May contain", none: "Not found" }[s] === "Not found" && !a.hasIngredients ? "Unknown" : { contains: "Contains", check: "Check label", may: "May contain", none: "Not found" }[s]}</span></li>`; }).join("")}</ul>
      ${others.length ? `<details><summary>Other allergens in this product (${others.length})</summary><p class="mute">${esc(listJoin(others.map((id) => NAME[id] + " (" + { contains: "contains", check: "check", may: "may contain" }[R[id].status] + ")")))}</p></details>` : ""}</div>
    ${a.hasIngredients ? `<div class="card"><h2>Ingredients</h2><p class="ing">${highlight(p.ingredients, terms)}</p></div>` : ""}
    <p class="notice">${p.sample ? "Sample product made up for demonstration." : `Data from Open Food Facts, last updated ${esc(updated)}. Recipes change, so always check the pack.`}</p>
    <div class="row"><a class="btn pri" href="#scan">Scan another</a><button id="copy">Copy result</button></div>
    ${p.sample ? "" : `<p class="mute" style="margin-top:12px">Something wrong? <a href="https://world.openfoodfacts.org/product/${esc(p.code)}">Correct it on Open Food Facts</a>.</p>`}`;
  $("#copy").onclick = async () => {
    const txt = `ProteinLens: ${p.name}${p.sample ? "" : " (" + p.code + ")"}\n${head}. ${sub}\nData confidence: ${conf.level}`;
    try { await navigator.clipboard.writeText(txt); $("#copy").textContent = "Copied"; } catch (e) { $("#copy").textContent = "Copy not available"; }
  };
  app.focus(); announce(head);
  addHistory({ code: p.code, name: p.name, v, label });
}

// Adds a scan to the history (no duplicates, maximum 30 items).
function addHistory(h) {
  hist = [{ ...h, t: Date.now() }, ...hist.filter((x) => x.code !== h.code)].slice(0, 30);
  store.set("history", hist);
}

/* =========================================================================
   CAMERA SCANNING
   Uses the open-source html5-qrcode library. It is only downloaded when the
   user taps the camera button, so the app loads quickly for everyone else.
   If it fails (no camera, permission refused), the user can type the number.
   ========================================================================= */
function loadLib() {
  if (window.Html5Qrcode) return Promise.resolve(true);
  return new Promise((res) => {
    const s = document.createElement("script");
    s.src = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
    s.onload = () => res(true); s.onerror = () => res(false);
    document.head.appendChild(s);
  });
}
async function startCamera() {
  const msg = $("#cmsg"), btn = $("#cam");
  btn.disabled = true; msg.textContent = "Starting camera…";
  if (!(await loadLib()) || !window.Html5Qrcode) { msg.textContent = "The camera scanner couldn't load. Type the barcode number instead."; btn.disabled = false; return; }
  const F = window.Html5QrcodeSupportedFormats;
  $("#reader").hidden = false;
  try {
    scanner = new window.Html5Qrcode("reader", { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E], verbose: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
    await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: (w, h) => ({ width: Math.floor(Math.min(w * 0.85, 320)), height: Math.floor(Math.min(h * 0.45, 160)) }) },
      (code) => { lookup(code.replace(/\D/g, "")); }, () => {});
    msg.textContent = "Point the camera at the barcode.";
    btn.textContent = "Stop camera"; btn.disabled = false; btn.onclick = () => { stopCamera(); scanView(); };
  } catch (e) {
    $("#reader").hidden = true; btn.disabled = false;
    msg.textContent = "Camera not available. Allow camera access in your browser settings, or type the barcode number.";
  }
}
// Turns the camera off when leaving the scan screen (saves battery and privacy).
function stopCamera() { if (scanner) { const s = scanner; scanner = null; s.stop().catch(() => {}).finally(() => { try { s.clear(); } catch (e) { /* already cleared */ } }); } }

/* =========================================================================
   NAVIGATION
   The app uses the part of the URL after # to decide which screen to show
   (#scan, #profile, #history, #about, #result). This means the browser's back
   button works and no page reloads are needed.
   ========================================================================= */
function route() {
  stopCamera();
  const v = (location.hash || "#scan").slice(1);
  document.querySelectorAll("nav.tabs a").forEach((x) => { if (x.dataset.v === v) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
  if (!profile && v !== "about") return profileView(true);
  if (v === "profile") return profileView(false);
  if (v === "history") return historyView();
  if (v === "about") return aboutView();
  if (v === "result") { if (app.dataset.view === "result" || app.dataset.view === "loading") return; return current ? showResult(current) : scanView(); }
  scanView();
}
window.addEventListener("hashchange", route);   // redraw when the # part of the URL changes
route();                                          // draw the first screen when the app opens
}
