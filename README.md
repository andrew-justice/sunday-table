# Sunday Table

A weekly meal planner for our family. It plans quick lunches and dinners (30 minutes or less) around the week's Whole Foods sales and a weekly budget. It also builds one shopping list split across Whole Foods, Big Y and Costco, and keeps track of the pantry. It runs as a home-screen web app on both phones and works offline once loaded.

Live app: https://andrew-justice.github.io/sunday-table/

## On the phones
- **iPhone:** open the link in Safari, tap Share, then **Add to Home Screen**.
- **Andrew's phone (planner):** choose "I plan our meals", set the budget and servings, then plan the week. Swap anything you don't want, lock the week, and the list is ready.
- **Megan's phone (viewer):** choose "I'm following the plan" and enter the family passcode. She sees the locked week, the recipes and the list, and can check items off on her own phone.

## What it does
- **Planner:** fills each lunch and dinner within the budget and gives an edge to sale items, in-season recipes, toddler-friendly meals and food already in the pantry. Pinned meals stay put when you re-plan. Swap shows the best alternatives and what each does to the week's total.
- **Kitchen and season:** turn off any appliance or cooking style (grill, stir-fry, air fryer and so on). The season setting is changed by hand; winter turns the grill off and summer turns it back on.
- **Recipes:** 250 recipes, every one 30 minutes or less: the 72 originals, a 30-recipe winter set, 20 spring and 30 summer recipes (10 of them for the grill), and 50 from Thai, Vietnamese, Korean, Japanese, Chinese, Indian, Mediterranean, Mexican, Latin, Caribbean and European kitchens, and 48 classics (12 each of traditional American, Italian, French and Greek). The library filters by meal, time, vegetarian, toddler favorites, in season, on sale, loved, favorites and new, with a cuisine menu. Each has detailed steps, a cooking mode that keeps the screen on, tappable timers that ring, toddler notes and a per-serving Nutrition Facts label calculated from USDA ingredient data, with sodium taken from the labels of the products the list buys, and an estimated serving size: weight in grams and ounces for every recipe, plus cups for soups, stews, curries, pasta and grain dishes (with the rice or couscous listed separately) or a count for tacos, burgers and sandwiches. A recipe file's `serving:` line overrides the description.
- **Ratings:** after a meal, tap Loved it, Fine or Not again on the week screen, then whether the toddler ate it. Loved meals come up more often, "Not again" drops a recipe from the rotation (undo from the recipe page), and meals the toddler passes on get a nudge down.
- **Sunday prep:** once the week is locked, a prep list collects the chopping that keeps (onions, peppers, carrots, garlic and so on), rice to cook ahead, sauces and other make-ahead steps, and meat to freeze for later in the week. **Add to Calendar** downloads a calendar file with the prep session, night-before thaw reminders and optional start-dinner alerts. Prep day and times are in Settings.
- **Spending:** log what each shop cost, or scan a receipt (needs the Claude key). Claude reads the lines and matches them to your items; you check the matches, and the prices you keep replace the Big Y and Costco estimates. The week screen shows spent against planned, and History compares past weeks.
- **Shopping list:** every item has a number (#105 is baby spinach), so `105, 316x2, milk` adds three things. You also get Usuals, per-store tickets, and a **Fill my cart** walk-through that opens each product's page at Whole Foods (or Amazon) with the amount to add, remembers what's in, and can copy the list for Alexa. Amazon's multi-item cart link no longer accepts Whole Foods groceries, so there is no single link that fills the cart. Any item can be moved to Big Y or Costco, and you can type in your own prices.
- **Pantry:** checked-off purchases stock it, and meals you rate or mark cooked draw it down. When a week ends, meals nobody marked count as made; a card on the new week lets you put the food back for any you skipped. Fresh food left from an earlier week stops counting when it has under two good days left (meat that freezes well is assumed frozen), and usuals such as milk replace last week's instead of adding up. Barcode scanning (Open Food Facts) and manual entry work without AI. Staples such as oil, spices and vinegar are assumed on hand until you switch one off.
- **Timers:** count by the clock (`js/timers.js`), so a locked phone, another app or a reload doesn't slow them. They show in cooking mode and above the tabs, keep the screen on and ring when done. A web app can only ring while it's on screen. Settings has a button to hear the sound.
- **Import:** saved recipe web pages import offline from their schema.org data. PDF, Word and text files go through a simple parser you review. With an Anthropic API key, Claude reads whole cookbooks and receipts, recognizes pantry photos and writes a new recipe on request.
- **Themes:** Basil, Saltbox, Market, Blueprint, Night kitchen, or Match phone.

## Family sharing
The locked week is encrypted on Andrew's phone (AES-256-GCM, with a key derived from the family passcode by PBKDF2) and saved to `data/family.enc` in this repo. The file is public but unreadable without the passcode.

Publishing needs a GitHub fine-grained personal access token. Create it under GitHub Settings → Developer settings → Fine-grained tokens. Give it access to only this repository, with **Contents: Read and write**. Paste it on the planner phone under Settings → Family sharing. The token stays on that phone and is never committed.

## Weekly sales and prices
`.github/workflows/weekly-sales.yml` runs `tools/fetch_deals.mjs` on Wednesday mornings, when the new flyer starts, and Sunday mornings. It reads the Whole Foods South Windsor (store 10794) sales flyer into `data/deals.json` and current shelf prices for every catalog product into `data/prices.json`, then commits them. Prices depend on the store a browsing session is set to, so the job first sets its session to pickup at South Windsor (as the website does) and stops without saving prices if Whole Foods answers with any other store. You can also run it by hand from the Actions tab.

Big Y and Costco prices start as estimates (Costco sizes and prices from typical warehouse prices; Big Y falls back to the Whole Foods price) until you enter real ones on the list.

## Rebuilding the recipe and ingredient data
Recipes live in plain text in `tools/recipes/*.txt` and ingredients in `tools/catalog_src.py`. A recipe's `ahead: <days> | <step>` lines feed the Sunday prep list (how many days the make-ahead step keeps). `tools/wfm_harvest.json` holds the Whole Foods product matches and shelf prices from December 2026. `tools/wfm_labels.json` holds the Nutrition Facts of those products: the build takes sodium from it, plus calories and macros for the items marked `"all": true`, and stops if a label belongs to a different product than the one the list buys. Everything else comes from USDA. To rebuild `data/*.json`, get `usda.sql3` from github.com/alyssaq/usda-sqlite, then:

```
cd tools
USDA_DB=/path/to/usda.sql3 python3 build_data.py
```

Item numbers are fixed in `tools/item_numbers.json`, so adding ingredients never renumbers existing ones.

## Privacy
Everything is stored on each phone (localStorage). Use Settings → Back up before switching phones. Prices, imported recipes and API keys never leave the phone, except imported recipes that are in a shared week, which travel inside the encrypted family file.
