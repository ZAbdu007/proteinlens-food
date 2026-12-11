/*
 * Unit tests for the ProteinLens allergen engine (engine.js)
 * Author: Student 33799813, IS53013B Digital Venture Creation, Coursework 2
 * Run with:  node tests/engine.test.js
 *
 * Each test gives the engine a piece of ingredient text and checks the result.
 * I included two kinds of test:
 *   - hidden names that MUST be found (e.g. whey = milk, semolina = gluten)
 *   - false friends that must NOT be flagged (e.g. coconut milk, nutmeg)
 * Whenever I found a mistake while building the app, I added a test for it,
 * so the same mistake can't come back later.
 */
const E = require("../engine.js");
const cases = [
  // [description, ingredients, expected statuses {id: status}]
  ["Whey decoded as milk", "Oats, sugar, whey powder, salt", { milk: "contains", gluten: "contains" }],
  ["Casein and sodium caseinate", "Water, sodium caseinate, flavouring", { milk: "contains" }],
  ["Cocoa butter is not milk", "Sugar, cocoa butter, cocoa mass, emulsifier (sunflower lecithin)", { milk: "none", soya: "none" }],
  ["Coconut milk is not milk", "Apple juice, coconut milk (5.5%), lemon juice", { milk: "none", treenuts: "none" }],
  ["Lactic acid is not milk", "Water, vinegar, lactic acid, salt", { milk: "none" }],
  ["Peanut butter is peanut, not milk or tree nut", "Peanut butter (100% peanuts)", { peanuts: "contains", milk: "none", treenuts: "none" }],
  ["Arachis oil is peanut", "Rice, arachis oil", { peanuts: "contains" }],
  ["Buckwheat is not wheat", "Buckwheat flour, water, salt", { gluten: "none" }],
  ["Semolina and durum are gluten", "Durum wheat semolina, water", { gluten: "contains" }],
  ["Couscous is gluten", "Couscous (80%), dried vegetables", { gluten: "contains" }],
  ["Malt extract is gluten", "Rice, sugar, barley malt extract", { gluten: "contains" }],
  ["Maltodextrin is not malt", "Maltodextrin, flavouring", { gluten: "none" }],
  ["Soy sauce: soya and wheat", "Soy sauce (water, soybeans, wheat, salt)", { soya: "contains", gluten: "contains" }],
  ["Unspecified lecithin needs checking", "Sugar, emulsifier: lecithin", { soya: "check" }],
  ["Soya lecithin contains soya", "Sugar, emulsifier: soya lecithin", { soya: "contains" }],
  ["Marzipan is almond", "Sugar, marzipan (almonds, sugar)", { treenuts: "contains" }],
  ["Nutmeg and coconut are not tree nuts", "Flour, nutmeg, desiccated coconut", { treenuts: "none", gluten: "none" }],
  ["Praline needs checking", "Chocolate, praline filling", { treenuts: "check" }],
  ["May contain nuts is a trace, not an ingredient", "Flour (wheat), sugar. May contain nuts.", { treenuts: "may", gluten: "contains" }],
  ["Factory warning is a trace", "Oats, honey. Made in a factory that also handles peanuts and sesame.", { peanuts: "may", sesame: "may", gluten: "contains" }],
  ["Albumen is egg", "Sugar, dried egg albumen", { eggs: "contains" }],
  ["Lactalbumin is milk, not egg", "Lactalbumin, water", { milk: "contains", eggs: "none" }],
  ["Eggplant is not egg", "Eggplant, tomato, olive oil", { eggs: "none" }],
  ["Mustard found in a sandwich filling", "Chicken, mayonnaise, mustard seeds", { mustard: "contains", eggs: "contains" }],
  ["Worcestershire sauce needs a fish check", "Beef, worcestershire sauce", { fish: "check" }],
  ["Anchovies are fish", "Tomato, anchovies, capers", { fish: "contains" }],
  ["Shellfish is not fish", "Rice, shellfish stock", { fish: "none", crustaceans: "check", molluscs: "check" }],
  ["Scampi is crustacean", "Scampi (langoustine), breadcrumb (wheat)", { crustaceans: "contains", gluten: "contains" }],
  ["Calamari is mollusc", "Calamari, flour", { molluscs: "contains" }],
  ["Celeriac is celery", "Potato, celeriac, onion", { celery: "contains" }],
  ["Tahini is sesame", "Chickpeas, tahini, lemon", { sesame: "contains" }],
  ["E223 is a sulphite", "Potatoes, preservative (E223)", { sulphites: "contains" }],
  ["Sodium metabisulphite is a sulphite", "Prawns, sodium metabisulphite", { sulphites: "contains", crustaceans: "contains" }],
  ["Lupin flour", "Wheat flour, lupin flour", { lupin: "contains", gluten: "contains" }],
  ["Open Food Facts underscores", "_Milk_ chocolate (sugar, _milk_ powder), _hazelnuts_", { milk: "contains", treenuts: "contains" }],
  ["Milk-free label is not milk", "Rice, sugar. Milk-free.", { milk: "none" }],
  ["Creamy is not cream", "Creamy texture vegetable spread (rapeseed oil, water)", { milk: "none" }],
  ["Butter beans are not butter", "Butter beans, water, salt", { milk: "none" }],
  ["Gluten-free oats are not gluten", "Gluten-free oats, honey", { gluten: "none" }],
  ["Empty ingredients", "", { milk: "none", peanuts: "none" }]
];
let pass = 0, fail = 0;
for (const [desc, ing, exp] of cases) {
  const r = E.analyse({ ingredients: ing });
  const bad = Object.entries(exp).filter(([id, st]) => r.results[id].status !== st)
    .map(([id, st]) => `${id}: expected ${st}, got ${r.results[id].status}`);
  if (bad.length) { fail++; console.log("FAIL  " + desc + "\n      " + bad.join("; ")); } else { pass++; console.log("pass  " + desc); }
}
// Database tags are merged in even when the text misses them
const db = E.analyse({ ingredients: "Sugar, flavouring", allergensTags: ["en:milk"], tracesTags: ["en:nuts"] });
const dbOk = db.results.milk.status === "contains" && db.results.treenuts.status === "may";
console.log((dbOk ? "pass" : "FAIL") + "  Database allergen and trace tags are used"); dbOk ? pass++ : fail++;
// Barcode check digits
const bc = [["5010003000131", true], ["5000171002808", true], ["5010003000132", false], ["12345", false]];
for (const [c, v] of bc) { const ok = E.validBarcode(c) === v; console.log((ok ? "pass" : "FAIL") + "  Barcode " + c + " valid=" + v); ok ? pass++ : fail++; }
console.log(`\n${pass} passed, ${fail} failed, ${pass + fail} total`);
process.exit(fail ? 1 : 0);
