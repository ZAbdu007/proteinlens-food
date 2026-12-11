/*
 * ProteinLens Food - allergen detection engine (version 1.0)
 * Author: Student 33799813, IS53013B Digital Venture Creation, Coursework 2
 *
 * What this file does:
 *   Takes the ingredient text of a food product and works out, for each of the
 *   14 allergens that UK law requires labels to declare, whether the product
 *   "contains" it, needs a "check", "may contain" it, or "none" was found.
 *
 * Rule-based matching:
 *   Each match can be traced to an ingredient and tested.
 *
 * The file works in two places:
 *   - in the browser, where it becomes window.PLEngine (used by app.js)
 *   - in Node.js, where it is exported so tests/engine.test.js can test it
 */
(function (root) {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. The 14 allergens
  // Each one has an id (used in the code), a name (shown to the user), and the
  // tag that Open Food Facts uses for the same allergen, so I can compare my
  // result with the database's own allergen list.
  // ---------------------------------------------------------------------------
  var ALLERGENS = [
    { id: "milk", name: "Milk", off: ["en:milk"] },
    { id: "eggs", name: "Eggs", off: ["en:eggs"] },
    { id: "gluten", name: "Gluten (cereals)", off: ["en:gluten"] },
    { id: "peanuts", name: "Peanuts", off: ["en:peanuts"] },
    { id: "treenuts", name: "Tree nuts", off: ["en:nuts"] },
    { id: "soya", name: "Soya", off: ["en:soybeans"] },
    { id: "fish", name: "Fish", off: ["en:fish"] },
    { id: "crustaceans", name: "Crustaceans", off: ["en:crustaceans"] },
    { id: "molluscs", name: "Molluscs", off: ["en:molluscs"] },
    { id: "celery", name: "Celery", off: ["en:celery"] },
    { id: "mustard", name: "Mustard", off: ["en:mustard"] },
    { id: "sesame", name: "Sesame", off: ["en:sesame-seeds"] },
    { id: "lupin", name: "Lupin", off: ["en:lupin"] },
    { id: "sulphites", name: "Sulphites", off: ["en:sulphur-dioxide-and-sulphites"] }
  ];

  // ---------------------------------------------------------------------------
  // 2. The name dictionary
  // For each allergen, a list of words that mean the product contains it.
  //   p = the pattern to search for (a regular expression, matched as a whole word)
  //   h = 1 if it is a "hidden" name, i.e. it doesn't say the allergen plainly
  //       (for example "casein" is milk). These get explained to the user.
  //   c = 1 if it only *might* contain it (for example "lecithin" can be soya,
  //       egg or sunflower), so the app says "check the label" instead.
  //   w = the plain-English explanation shown in the app.
  // I built this list from FSA guidance and by reading real UK labels.
  // ---------------------------------------------------------------------------
  var T = {
    milk: [
      { p: "milks?", w: "Milk." },
      { p: "skimmed milk powder|milk powder|milk solids|milk protein", w: "Milk." },
      { p: "whey(?: powder| protein)?", h: 1, w: "Whey is the liquid left after cheese-making. It is a milk protein." },
      { p: "casein|caseinates?|sodium caseinate|calcium caseinate", h: 1, w: "Casein is the main protein in milk." },
      { p: "lactose", h: 1, w: "Lactose is milk sugar and can carry traces of milk protein." },
      { p: "lactalbumin|lactoglobulin", h: 1, w: "A protein found in milk." },
      { p: "butter|buttermilk|butterfat|ghee", h: 1, w: "Made from milk fat." },
      { p: "cream|crème fraîche|creme fraiche|sour cream", h: 1, w: "Made from milk." },
      { p: "cheeses?|cheddar|mozzarella|parmesan|ricotta|mascarpone|paneer|quark|fromage frais", h: 1, w: "Cheese is made from milk." },
      { p: "yogh?urts?|kefir|curds?", h: 1, w: "Made from fermented milk." }
    ],
    eggs: [
      { p: "eggs?|egg yolks?|egg whites?|egg powder", w: "Egg." },
      { p: "albumen|albumin|ovalbumin|ovomucoid", h: 1, w: "Albumen is egg white protein." },
      { p: "lysozyme|e ?1105", h: 1, w: "Lysozyme (E1105) is an enzyme taken from egg white." },
      { p: "mayonnaise|meringues?", h: 1, w: "Made with egg." }
    ],
    gluten: [
      { p: "wheat|wheat flour|wholewheat|wheatgerm|wheat starch", w: "Wheat contains gluten." },
      { p: "barley|malted barley", w: "Barley contains gluten." },
      { p: "rye", w: "Rye contains gluten." },
      { p: "oats?|oat flakes|oatmeal|oat flour", w: "Oats are listed as a gluten cereal in the UK unless labelled gluten-free." },
      { p: "spelt|kamut|khorasan|einkorn|emmer|farro|triticale|freekeh", h: 1, w: "A type of wheat or close relative, so it contains gluten." },
      { p: "durum|semolina|farina|couscous|bulgh?u?a?r|seitan", h: 1, w: "Made from wheat, so it contains gluten." },
      { p: "malt|malt extract|malt vinegar|malt flour", h: 1, w: "Malt is usually made from barley, which contains gluten." }
    ],
    peanuts: [
      { p: "peanuts?|peanut butter|peanut oil", w: "Peanut." },
      { p: "groundnuts?|monkey nuts?|arachis oil|arachis", h: 1, w: "Another name for peanut." }
    ],
    treenuts: [
      { p: "almonds?|hazelnuts?|walnuts?|cashews?|pecans?|brazil nuts?|pistachios?|macadamias?|queensland nuts?", w: "A tree nut." },
      { p: "marzipan|frangipane|gianduja|nut paste", h: 1, w: "Made from almonds or hazelnuts." },
      { p: "pralines?|nougat", h: 1, c: 1, w: "Usually made with nuts. Check the label." },
      { p: "nuts|mixed nuts|nut oil", c: 1, w: "Nuts of an unnamed type. Check the label." }
    ],
    soya: [
      { p: "soya?|soy beans?|soybeans?|soya beans?|soja", w: "Soya." },
      { p: "edamame|tofu|tempeh|miso|tamari|shoyu|natto", h: 1, w: "Made from soya beans." },
      { p: "textured vegetable protein|tvp", h: 1, c: 1, w: "Usually made from soya. Check the label." },
      { p: "lecithin|e ?322", h: 1, c: 1, w: "Lecithin (E322) can come from soya, egg or sunflower. Check the label for its source." }
    ],
    fish: [
      { p: "fish|fish sauce|fish oil|fish gelatine", w: "Fish." },
      { p: "anchov(?:y|ies)|cod|salmon|tuna|sardines?|mackerel|haddock|pollock|pollack|hake|plaice|trout|herrings?|pilchards?|whitebait|kippers?|coley|basa|tilapia", w: "A type of fish." },
      { p: "surimi", h: 1, w: "Surimi is made from processed fish." },
      { p: "worcestershire sauce", h: 1, c: 1, w: "Worcestershire sauce usually contains anchovies (fish)." }
    ],
    crustaceans: [
      { p: "crabs?|lobsters?|prawns?|shrimps?|crayfish|langoustines?|krill", w: "A crustacean." },
      { p: "scampi", h: 1, w: "Scampi is made from langoustine, a crustacean." },
      { p: "shellfish", c: 1, w: "Shellfish can mean crustaceans or molluscs. Check the label." }
    ],
    molluscs: [
      { p: "mussels?|oysters?|clams?|scallops?|squid|octopus|cuttlefish|snails?|escargots?|whelks?|cockles?|abalone|oyster sauce", w: "A mollusc." },
      { p: "calamari", h: 1, w: "Calamari is squid, a mollusc." },
      { p: "shellfish", c: 1, w: "Shellfish can mean crustaceans or molluscs. Check the label." }
    ],
    celery: [
      { p: "celery|celery seed|celery salt", w: "Celery." },
      { p: "celeriac", h: 1, w: "Celeriac is celery root." }
    ],
    mustard: [
      { p: "mustards?|mustard seeds?|mustard flour|mustard oil|dijon", w: "Mustard." }
    ],
    sesame: [
      { p: "sesame|sesame seeds?|sesame oil", w: "Sesame." },
      { p: "tahini|tahina|halva|halvah|gomasio|benne", h: 1, w: "Made from sesame seeds." }
    ],
    lupin: [
      { p: "lupin|lupine|lupin flour", w: "Lupin." }
    ],
    sulphites: [
      { p: "sulphites?|sulfites?", w: "Sulphites." },
      { p: "sulphur dioxide|sulfur dioxide|(?:sodium|potassium) (?:meta)?bisulphite|metabisulphite|metabisulfite", h: 1, w: "A sulphite preservative." },
      { p: "e ?22[0-8]", h: 1, w: "E220 to E228 are sulphite preservatives." }
    ]
  };

  // ---------------------------------------------------------------------------
  // 3. False friends
  // Words that LOOK like an allergen but are not, e.g. "coconut milk" is not
  // dairy and "nutmeg" is not a nut. These are removed from the text before
  // searching, otherwise the app would give false alarms. False alarms are a
  // real problem: if the app cries wolf, users stop trusting the warnings.
  // ---------------------------------------------------------------------------
  var EXCLUDE = {
    milk: ["coconut milk", "coconut cream", "creamed coconut", "almond milk", "oat milk", "soya milk", "soy milk", "rice milk",
      "cocoa butter", "peanut butter", "nut butter", "shea butter", "butter beans?", "cream of tartar", "salad cream",
      "milk[- ]free", "dairy[- ]free", "free from milk"],
    eggs: ["eggplant", "eggs?[- ]free", "free from eggs?"],
    gluten: ["gluten[- ]free oats?", "buckwheat", "oat[- ]free", "wheat[- ]free", "free from wheat"],
    soya: ["sunflower lecithin", "rapeseed lecithin", "egg lecithin"],
    treenuts: ["coconuts?", "nutmeg", "doughnuts?", "butternut", "pine nuts?", "peanuts?", "groundnuts?", "monkey nuts?", "chestnuts?", "nut[- ]free", "free from nuts"],
    fish: ["shellfish", "fish[- ]free"],
    mustard: [],
    sesame: [],
    crustaceans: [], molluscs: [], celery: [], lupin: [], sulphites: [], peanuts: []
  };

  // ---------------------------------------------------------------------------
  // 4. "May contain" warnings
  // This pattern finds precautionary sentences like "May contain nuts" or
  // "Made in a factory that also handles sesame". I cut these out of the main
  // ingredient text and check them separately, because "may contain" is not
  // the same as "contains" and the app shows it on a separate card.
  // ---------------------------------------------------------------------------
  var TRACE_RE = /(may (?:also )?contain[^.;]*|may be present[^.;]*|(?:made|produced|prepared|packed) (?:in|on) (?:a |an )?(?:factory|site|kitchen|facility|environment|premises|line)[^.;]*|not suitable for[^.;]*allerg[^.;]*|traces? of[^.;]*)/gi;

  // Turns a pattern into a regular expression that only matches WHOLE words.
  // Without this, "egg" would match inside "eggplant" and "oat" inside "goat".
  function compile(src) {
    return new RegExp("(?:^|[^a-zà-ÿ])(" + src + ")(?![a-zà-ÿ])", "gi");
  }

  // Build all the regular expressions once when the file loads, instead of
  // rebuilding them every time a product is scanned (this makes it faster).
  var C = {};
  ALLERGENS.forEach(function (a) {
    C[a.id] = {
      terms: T[a.id].map(function (t) {
        return { re: compile(t.p), h: !!t.h, c: !!t.c, w: t.w };
      }),
      ex: (EXCLUDE[a.id] || []).map(function (e) { return new RegExp(e, "gi"); })
    };
  });

  // Cleans up the ingredient text so the patterns match reliably.
  function normalise(text) {
    return (text || "").toLowerCase()
      .replace(/_/g, " ")              // Open Food Facts marks allergens like _milk_, so remove the underscores
      .replace(/[‘’]/g, "'")           // curly apostrophes -> straight ones
      .replace(/\s+/g, " ");           // collapse extra spaces and line breaks
  }

  // Searches the text for one allergen and returns every matching word found.
  function scan(text, id) {
    var cfg = C[id];
    var t = text;
    var found = [];

    // Step 1: blank out the false friends for this allergen
    cfg.ex.forEach(function (re) { t = t.replace(re, " "); });

    // Step 2: look for every name in the dictionary
    cfg.terms.forEach(function (term) {
      term.re.lastIndex = 0;   // reset, because a global regex remembers where it stopped last time
      var m;
      while ((m = term.re.exec(t)) !== null) {
        var word = m[1].trim();
        // only add each word once, even if it appears several times in the list
        var alreadyFound = found.some(function (f) { return f.term === word; });
        if (!alreadyFound) {
          found.push({ term: word, hidden: term.h, check: term.c, why: term.w });
        }
      }
    });
    return found;
  }

  // ---------------------------------------------------------------------------
  // 5. Main function: analyse a product
  // Input:  { ingredients: "text", allergensTags: [...], tracesTags: [...] }
  // Output: for every allergen, a status plus the words that caused it.
  // ---------------------------------------------------------------------------
  function analyse(product) {
    var raw = normalise(product.ingredients);

    // Split the text into the "may contain" part and the real ingredients
    var traceText = (raw.match(TRACE_RE) || []).join(" ; ");
    var mainText = raw.replace(TRACE_RE, " ");

    // The allergens that Open Food Facts contributors have already tagged
    var tagSet = (product.allergensTags || []).concat([]);
    var traceTags = product.tracesTags || [];

    var out = { hasIngredients: raw.trim().length > 0, results: {} };

    ALLERGENS.forEach(function (a) {
      var hits = out.hasIngredients ? scan(mainText, a.id) : [];
      var sure = hits.filter(function (h) { return !h.check; });   // definitely contains
      var maybe = hits.filter(function (h) { return h.check; });   // needs checking
      var traces = scan(traceText, a.id);                          // in a "may contain" warning

      // Did the database tag this allergen too? If so I trust it even if my
      // text search missed it, because missing an allergen is the worst error.
      var inDb = a.off.some(function (t) { return tagSet.indexOf(t) > -1; });
      var inDbTraces = a.off.some(function (t) { return traceTags.indexOf(t) > -1; });

      // Decide the status, most serious first
      var status = "none";
      if (sure.length || inDb) status = "contains";
      else if (maybe.length) status = "check";
      else if (traces.length || inDbTraces) status = "may";

      out.results[a.id] = { status: status, hits: sure, maybe: maybe, traces: traces, inDb: inDb, inDbTraces: inDbTraces };
    });
    return out;
  }

  // ---------------------------------------------------------------------------
  // 6. Data confidence
  // This is separate from the allergen result. It answers "how much should you
  // trust this database record?". In my Coursework 1 interviews, users said they
  // wanted honesty about uncertainty, so this is shown on every result.
  // Score out of 6:
  //   +2 ingredient list exists   +1 it is in English   +1 updated in last 2 years
  //   +1 contributors marked the ingredients complete   +1 whole record complete/checked
  // 5-6 = High, 3-4 = Medium, otherwise Low (and always Low with no ingredients).
  // ---------------------------------------------------------------------------
  function confidence(p) {
    var score = 0;
    var notes = [];   // the reasons, shown to the user under the rating

    if (p.ingredients && p.ingredients.trim().length > 15) { score += 2; notes.push("Ingredient list available"); }
    else notes.push("No ingredient list in the database");

    if (p.ingredientsEnglish) { score += 1; notes.push("Ingredients in English"); }
    else if (p.ingredients) notes.push("Ingredients not in English, so some names may be missed");

    // how old the record is, in years (31557600 = seconds in a year)
    var age = p.lastModified ? (Date.now() / 1000 - p.lastModified) / 31557600 : 99;
    if (age < 2) { score += 1; notes.push("Updated in the last two years"); }
    else notes.push(p.lastModified ? "Not updated for over two years, so the recipe may have changed" : "No update date");

    var states = p.states || [];
    if (states.indexOf("en:ingredients-completed") > -1) { score += 1; notes.push("Contributors marked the ingredients complete"); }
    if (states.indexOf("en:complete") > -1 || states.indexOf("en:checked") > -1) { score += 1; notes.push("Product record marked complete or checked"); }

    var level = score >= 5 ? "High" : score >= 3 ? "Medium" : "Low";
    if (!p.ingredients) level = "Low";
    return { level: level, score: score, notes: notes };
  }

  // ---------------------------------------------------------------------------
  // 7. Barcode check
  // The last digit of a barcode is a check digit. This uses the standard GS1
  // method (weights of 3 and 1) to catch typing mistakes before calling the API.
  // Works for EAN-8, UPC-A (12 digits), EAN-13 and GTIN-14.
  // ---------------------------------------------------------------------------
  function validBarcode(code) {
    if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
    var d = code.split("").map(Number);
    var check = d.pop();
    var sum = 0;
    d.reverse().forEach(function (n, i) { sum += n * (i % 2 === 0 ? 3 : 1); });
    return (10 - (sum % 10)) % 10 === check;
  }

  // Make the functions available to the app (browser) or the tests (Node)
  var api = { ALLERGENS: ALLERGENS, analyse: analyse, confidence: confidence, validBarcode: validBarcode, normalise: normalise, version: "1.0" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PLEngine = api;
})(this);
