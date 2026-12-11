# ProteinLens Food – MVP v1.0

Scan a food barcode and see whether the ingredients contain your allergens, including ones hidden under technical names (whey → milk, albumen → egg, semolina → wheat, E220–E228 → sulphites). Each result comes with a **data-confidence** rating, so you can see how far to trust the product information.

**Live app:** https://YOUR-USERNAME.github.io/proteinlens-food/
**Accuracy test page:** https://YOUR-USERNAME.github.io/proteinlens-food/accuracy.html
**Landing page:** https://YOUR-USERNAME.github.io/proteinlens-food/landing.html

> ProteinLens gives information, not medical advice. It never says a product is "safe". Always check the pack.

## Core user journey (for the marker)

1. Open the link on a phone (Chrome or Safari). Choose your allergens and tap **Continue to scan**.
2. Tap **Scan barcode with camera** and allow camera access. Point the camera at a packet barcode, or type the number in (try `5010003000131`).
3. Read the result: the verdict banner, any "may contain" warning, the data confidence, the hidden names decoded, a status for each of your allergens and the highlighted ingredient list.
4. **History** lists recent scans. **About** explains how it works, its limits and privacy.

If no packet or camera is available, the **Try a sample** buttons run the whole journey offline on four made-up products. They cover each kind of result: contains, may contain, none found and no data.

## What's in the MVP and what isn't

| In (tests the value proposition) | Left out for now (and why) |
|---|---|
| All 14 UK regulated allergens | Accounts and cloud sync: not needed to test the value, and they would add GDPR risk |
| 150+ ingredient names, including hidden names and E-numbers | Restaurant and menu checking: a different data source and liability profile |
| Separate handling of "may contain" warnings | Photographing labels to read them (OCR): planned for v1.2, for products not in the database |
| Data-confidence rating (completeness, language, age) | Premium features (family profiles, alerts): to be validated by the pricing survey first |
| Camera scanning, manual entry, offline samples | Native app-store apps: a web app is enough to test, and costs nothing to update |
| Accessibility: larger text, screen-reader announcements, 48px targets, dark mode | |

## Design decisions

- **Never "safe".** The best possible result is "None of your allergens found in the listed ingredients", shown in information blue rather than green. This came from CW1 interviews: users distrusted apps that gave a green tick.
- **Confidence is shown separately from risk.** A product with no allergens found but *Low* confidence is not reassuring, and the app says so.
- **The engine runs in the browser.** Ingredient text is analysed on the device, and nothing about the user is sent anywhere. Only the barcode goes to Open Food Facts.
- **Avoiding false matches matters as much as finding allergens.** The engine excludes coconut milk, cocoa butter, nutmeg, butternut, buckwheat and "dairy-free", among others, because false alarms teach users to ignore warnings.
- **Database tags are merged in.** If Open Food Facts contributors tagged an allergen that is not in the text, the app still flags it and says where it came from.

## Testing

- `node tests/engine.test.js` runs 45 automated tests: 40 ingredient cases (hidden names, false-friend exclusions, may-contain, underscores in Open Food Facts text), a database-tag merge test and 4 barcode check-digit tests. **Result: 45/45 pass.**
- `accuracy.html` compares the engine against Open Food Facts allergen tags on any list of real barcodes. You record a "pack check" verdict for each product and can export a CSV for the report.
- The simplified version has been checked with the automated engine tests. Live camera and database access require testing on a connected device.

## Files

| File | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | The app: profile, scan, result, history, about |
| `engine.js` | Allergen detection engine and confidence score (no dependencies, also runs in Node) |
| `accuracy.html`, `accuracy.js` | Accuracy test tool |
| `landing.html` | Launch landing page with pricing (brand and launch evidence) |
| `tests/engine.test.js` | Automated engine tests |

## Data and licences

Product data from [Open Food Facts](https://world.openfoodfacts.org), available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/). Barcode scanning uses [html5-qrcode](https://github.com/mebjas/html5-qrcode) (Apache 2.0), loaded only when the camera is used.

## Changelog

- **v1.0**: first working MVP. 14 allergens, hidden-name engine, confidence rating, camera scanning, history, accuracy test page.
- *CW1 prototype*: Figma screens and a clickable HTML mock-up, with milk, egg and peanut only and no real data.
