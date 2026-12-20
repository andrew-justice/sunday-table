"""Ingredient catalog source.

I(key, name, cat, usda, units, pack, est, q, ...)
  usda  : SR28 NDB id, or list of (id, fraction) blends, or None (free)
  units : grams per non-weight unit, e.g. {"each": 61, "cup": 128}; tbsp/tsp derive from cup
  pack  : (amount, unit, label) that the store sells; sold="lb" means weighed to need
  est   : estimated Whole Foods price for one pack (or per lb when sold="lb")
  q     : Whole Foods search phrase used to find the product and its Amazon item number
  kw    : phrases that match this item in a sale flyer; kwx: phrases that exclude a match
  costco: (amount, unit, label, est_price) when Costco carries a bulk size
  staple: pantry basic assumed on hand unless marked out
"""

C = []
CATS = {
    "produce": (100, "Produce"),
    "meat": (200, "Meat & Seafood"),
    "dairy": (300, "Dairy, Eggs & Deli"),
    "bakery": (400, "Bakery & Tortillas"),
    "pantry": (500, "Pantry"),
    "condiments": (600, "Oils, Vinegars & Sauces"),
    "frozen": (700, "Frozen"),
    "spices": (800, "Spices & Baking"),
}


def I(key, name, cat, usda, units=None, pack=(1, "each", "each"), est=None, q=None, kw=None, kwx=None,
      staple=False, store="wfm", costco=None, sold="pack", shelf=7, free=False):
    C.append(dict(key=key, name=name, cat=cat, usda=usda, units=units or {}, pack=pack, est=est, q=q or name,
                  kw=kw or [], kwx=kwx or [], staple=staple, store=store, costco=costco, sold=sold,
                  shelf=shelf, free=free))


# ---------------- Produce ----------------
I("apple", "Apples", "produce", 9003, {"each": 182}, (1, "each", "each"), 1.79, "organic gala apple", ["apple"], ["juice", "sauce", "cider", "chips"], shelf=21)
I("asparagus", "Asparagus", "produce", 11011, {"bunch": 450}, (1, "bunch", "1 lb bunch"), 4.99, "asparagus bunch", ["asparagus"])
I("avocado", "Avocados", "produce", 9038, {"each": 136}, (1, "each", "each"), 1.99, "organic hass avocado", ["avocado"], ["oil", "toast"], costco=(6, "each", "bag of 6", 7.99), shelf=5)
I("baby_potato", "Baby potatoes", "produce", 11355, {}, (24, "oz", "24 oz bag"), 5.99, "365 organic baby potatoes 24 oz", ["baby potatoes", "fingerling or baby potatoes"], shelf=21)
I("baby_spinach", "Baby spinach", "produce", 11457, {"cup": 30}, (5, "oz", "5 oz clamshell"), 3.99, "365 organic baby spinach 5 oz", ["spinach"], shelf=5)
I("basil", "Fresh basil", "produce", 2044, {"cup": 24}, (0.75, "oz", "0.75 oz pack"), 2.99, "organic basil fresh herb", ["basil"], ["pesto"], shelf=5)
I("bell_pepper", "Bell peppers", "produce", 11821, {"each": 120}, (1, "each", "each"), 1.79, "organic red bell pepper", ["bell pepper", "sweet pepper"], shelf=7)
I("broccoli", "Broccoli", "produce", 11090, {"head": 400, "cup": 91}, (1, "head", "crown"), 2.99, "organic broccoli crowns", ["broccoli"], ["baby broccoli", "broccolini", "rabe"], shelf=7)
I("carrot", "Carrots", "produce", 11124, {"each": 61, "cup": 128}, (1, "lb", "1 lb bag"), 1.49, "365 organic carrots 1 lb bag", ["carrot"], ["baby carrot", "cake", "juice"], shelf=21)
I("celery", "Celery", "produce", 11143, {"stalk": 40, "cup": 101, "bunch": 450}, (1, "bunch", "bunch"), 2.99, "organic celery", ["celery"], shelf=14)
I("cherry_tomato", "Cherry tomatoes", "produce", 11529, {"cup": 149}, (10, "oz", "10 oz clamshell"), 3.99, "organic cherry tomatoes", ["cherry tomato", "grape tomato"], shelf=6)
I("cilantro", "Cilantro", "produce", 11165, {"cup": 16, "bunch": 60}, (1, "bunch", "bunch"), 1.49, "organic cilantro bunch", ["cilantro"], shelf=5)
I("coleslaw_mix", "Coleslaw mix", "produce", 11109, {"cup": 70}, (14, "oz", "14 oz bag"), 2.99, "365 coleslaw mix", ["coleslaw", "cole slaw"], shelf=6)
I("corn_ear", "Sweet corn", "produce", 11167, {"each": 100}, (1, "each", "ear"), 0.79, "sweet corn on the cob", ["sweet corn", "corn on the cob"], shelf=3)
I("cucumber", "Cucumbers", "produce", 11205, {"each": 300, "cup": 119}, (1, "each", "each"), 1.49, "organic cucumber", ["cucumber"], ["pickle"], shelf=7)
I("garlic", "Garlic", "produce", 11215, {"clove": 3, "head": 40}, (1, "head", "head"), 0.79, "organic garlic", ["garlic"], ["powder", "naan", "bread", "salt", "sauce"], shelf=30)
I("ginger", "Fresh ginger", "produce", 11216, {"tbsp": 6, "tsp": 2}, (3, "oz", "3 oz piece"), 1.29, "organic ginger root", ["ginger"], ["ale", "snap", "beer", "kombucha", "chew"], shelf=21)
I("grapes", "Grapes", "produce", 9132, {"cup": 151}, (2, "lb", "2 lb bag"), 5.98, "organic red seedless grapes", ["grapes"], shelf=7)
I("green_beans", "Green beans", "produce", 11052, {"cup": 100}, (12, "oz", "12 oz bag"), 3.49, "organic green beans", ["green beans"], shelf=6)
I("green_onion", "Green onions", "produce", 11291, {"each": 15, "bunch": 90}, (1, "bunch", "bunch of 6"), 1.29, "organic green onions bunch", ["green onion", "scallion"], shelf=7)
I("jalapeno", "Jalapeño", "produce", 11979, {"each": 14}, (1, "each", "each"), 0.25, "jalapeno pepper", ["jalapeno", "jalapeño"], ["chips"], shelf=10)
I("brussels_sprouts", "Brussels sprouts", "produce", 11098, {"cup": 88}, (12, "oz", "12 oz bag, halved"), 3.49, "365 halved brussels sprouts 12 oz", ["brussels sprouts", "brussel sprouts"], ["shaved", "maple", "spicy"], shelf=7)
I("butternut_squash", "Butternut squash, cubed", "produce", 11485, {"cup": 140}, (16, "oz", "16 oz pack, cubed"), 5.99, "butternut squash cubed 16 oz", ["butternut squash"], ["soup", "ravioli", "roasted", "frozen", "cranberry"], shelf=5)
I("kale", "Kale", "produce", 11233, {"bunch": 200, "cup": 21}, (1, "bunch", "bunch"), 2.49, "organic lacinato kale bunch", ["kale"], ["chips"], shelf=5)
I("lemon", "Lemons", "produce", 9152, {"each": 48}, (1, "each", "each"), 0.89, "organic lemon", ["lemon"], ["lemonade", "juice"], costco=(5, "lb", "5 lb bag", 7.99), shelf=21)
I("lettuce_butter", "Butter lettuce", "produce", 11250, {"head": 160}, (1, "head", "living head"), 3.49, "organic living butter lettuce", ["butter lettuce", "boston lettuce"], shelf=5)
I("lime", "Limes", "produce", 9160, {"each": 30}, (1, "each", "each"), 0.50, "organic lime", ["lime"], ["chips", "seltzer", "sparkling"], shelf=14)
I("mandarin", "Mandarins", "produce", 9218, {"each": 76}, (2, "lb", "2 lb bag"), 5.99, "organic mandarins bag", ["mandarin", "clementine"], shelf=14)
I("mixed_greens", "Spring mix", "produce", 11253, {"cup": 36}, (5, "oz", "5 oz clamshell"), 3.99, "365 organic spring mix 5 oz", ["spring mix", "salad greens", "mixed greens"], shelf=5)
I("mushroom", "Mushrooms", "produce", 11260, {"cup": 70}, (8, "oz", "8 oz pack"), 2.99, "organic sliced white mushrooms 8 oz", ["mushroom"], shelf=5)
I("parsley", "Flat-leaf parsley", "produce", 11297, {"cup": 60, "bunch": 60}, (1, "bunch", "bunch"), 1.49, "organic italian parsley bunch", ["parsley"], shelf=6)
I("red_onion", "Red onions", "produce", 11282, {"each": 150, "cup": 160}, (1, "each", "each"), 1.10, "organic red onion", ["red onion"], shelf=30)
I("romaine", "Romaine hearts", "produce", 11251, {"heart": 200, "leaf": 10, "cup": 47}, (3, "heart", "3-pack hearts"), 3.99, "organic romaine hearts 3 count", ["romaine"], shelf=7)
I("shallot", "Shallots", "produce", 11677, {"each": 40}, (1, "each", "each"), 0.79, "organic shallot", ["shallot"], shelf=30)
I("snap_peas", "Sugar snap peas", "produce", 11300, {"cup": 63}, (8, "oz", "8 oz bag"), 3.49, "sugar snap peas 8 oz", ["snap pea"], shelf=5)
I("sweet_potato", "Sweet potatoes", "produce", 11507, {"each": 250}, (1, "lb", "by the lb"), 2.49, "organic sweet potato", ["sweet potato"], ["fries", "chips"], sold="lb", shelf=21)
I("tomato", "Tomatoes", "produce", 11529, {"each": 182, "cup": 180}, (1, "each", "each"), 1.50, "organic roma tomato", ["tomato"], ["cherry", "grape", "sun-dried", "sauce", "paste", "crushed", "diced", "soup", "salsa"], shelf=5)
I("yellow_onion", "Yellow onions", "produce", 11282, {"each": 150, "cup": 160}, (1, "each", "each"), 0.99, "organic yellow onion", ["yellow onion"], shelf=30)
I("zucchini", "Zucchini", "produce", 11477, {"each": 200}, (1, "each", "each"), 1.39, "organic zucchini", ["zucchini", "summer squash"], shelf=6)

# ---------------- Meat & seafood ----------------
I("bacon", "Bacon", "meat", 10123, {"slice": 28}, (12, "oz", "12 oz pack"), 6.49, "365 uncured bacon 12 oz", ["pork bacon", "bacon"], ["turkey"], shelf=10)
I("chicken_breast", "Chicken breasts, boneless", "meat", 5062, {}, (1, "lb", "by the lb"), 6.99, "365 boneless skinless chicken breast", ["chicken breast"], ["bone-in", "breaded", "nugget", "cooked"], sold="lb", costco=(6, "lb", "Kirkland ~6 lb pack", 23.00), shelf=2)
I("chicken_rotisserie", "Rotisserie chicken", "meat", 5013, {"cup": 140, "each": 560}, (1, "each", "whole bird"), 10.99, "whole foods rotisserie chicken", ["rotisserie chicken"], costco=(1, "each", "rotisserie chicken", 4.99), shelf=3)
I("chicken_sausage", "Chicken sausage, cooked", "meat", 7976, {}, (12, "oz", "12 oz pack"), 6.99, "chicken sausage fully cooked 12 oz", ["chicken sausage"], shelf=10)
I("chicken_tender", "Chicken tenders", "meat", 5062, {}, (1, "lb", "by the lb"), 7.49, "365 chicken breast tenders", ["chicken tender"], ["breaded", "nugget"], sold="lb", shelf=2)
I("chicken_thigh", "Chicken thighs, boneless", "meat", 5096, {}, (1, "lb", "by the lb"), 5.99, "365 boneless skinless chicken thighs", ["boneless chicken thigh", "boneless skinless chicken thigh", "chicken thigh"], ["bone-in"], sold="lb", costco=(4, "lb", "Kirkland ~4 lb pack", 15.00), shelf=2)
I("cod_fillet", "Cod fillets", "meat", 15015, {}, (1, "lb", "by the lb"), 13.99, "cod fillet", ["cod"], sold="lb", shelf=2)
I("deli_ham", "Sliced ham", "meat", 7029, {}, (8, "oz", "8 oz pack"), 5.99, "365 sliced ham 8 oz", ["ham"], ["spiral", "bone-in", "boneless pork ham", "hams"], shelf=7)
I("deli_turkey", "Sliced turkey breast", "meat", 7081, {}, (8, "oz", "8 oz pack"), 5.99, "365 oven roasted turkey breast sliced", ["turkey breast"], ["whole", "bone-in"], shelf=7)
I("flank_steak", "Flank steak", "meat", 13068, {}, (1, "lb", "by the lb"), 14.99, "flank steak", ["flank steak"], sold="lb", shelf=3)
I("ground_beef", "Ground beef 85/15", "meat", 23567, {}, (1, "lb", "1 lb pack"), 6.99, "365 ground beef 85% lean 1 lb", ["ground beef"], shelf=2, costco=(4, "lb", "Kirkland ~4 lb", 22.00))
I("ground_pork", "Ground pork", "meat", 10219, {}, (1, "lb", "1 lb pack"), 5.99, "ground pork", ["ground pork"], shelf=2)
I("ground_turkey", "Ground turkey", "meat", 5665, {}, (1, "lb", "1 lb pack"), 6.49, "365 ground turkey 93% lean", ["ground turkey"], shelf=2)
I("kielbasa", "Kielbasa", "meat", 7970, {"each": 340}, (12, "oz", "12 oz link"), 5.99, "365 uncured kielbasa pork sausage 12 oz", ["kielbasa", "polish sausage"], ["turkey"], shelf=14)
I("italian_sausage", "Italian sausage", "meat", 7036, {}, (1, "lb", "by the lb"), 6.99, "made in house italian pork sausage", ["italian sausage", "pork sausage"], ["chicken"], sold="lb", shelf=2)
I("meatballs_frozen", "Meatballs, frozen", "frozen", 7972, {}, (16, "oz", "16 oz bag"), 7.99, "365 frozen beef meatballs", ["meatball"], shelf=60)
I("pepperoni", "Pepperoni", "meat", 7057, {}, (4, "oz", "4 oz pack"), 4.49, "uncured pepperoni sliced", ["pepperoni"], ["pizza"], shelf=21)
I("pork_chop", "Pork chops, boneless", "meat", 10164, {"each": 170}, (1, "lb", "by the lb"), 6.99, "boneless pork loin chops", ["pork chop", "pork loin chop"], ["bone-in"], sold="lb", shelf=2)
I("pork_tenderloin", "Pork tenderloin", "meat", 10060, {}, (1, "lb", "by the lb"), 7.99, "pork tenderloin", ["pork tenderloin"], sold="lb", shelf=2)
I("salami", "Salami", "meat", 7926, {}, (4, "oz", "4 oz pack"), 5.49, "sliced italian salami", ["salami"], shelf=14)
I("salmon_canned", "Wild salmon, canned", "pantry", 15260, {"can": 340}, (14.75, "oz", "14.75 oz can"), 6.99, "365 wild pink salmon canned", ["canned salmon", "pink salmon"], shelf=365)
I("salmon_fillet", "Salmon fillets", "meat", 15236, {}, (1, "lb", "by the lb"), 12.99, "atlantic salmon fillet", ["salmon fillet", "atlantic salmon"], ["smoked", "king", "canned", "burger"], sold="lb", costco=(3, "lb", "Kirkland frozen 3 lb bag", 29.99), shelf=2)
I("shrimp", "Shrimp, raw peeled", "meat", 15149, {}, (1, "lb", "1 lb bag (frozen)"), 11.99, "365 frozen raw peeled deveined shrimp 1 lb", ["shrimp"], ["cooked", "colossal"], costco=(2, "lb", "Kirkland raw shrimp 2 lb", 19.99), shelf=60)
I("sirloin_steak", "Sirloin steak", "meat", 13929, {}, (1, "lb", "by the lb"), 12.99, "top sirloin steak", ["sirloin"], sold="lb", shelf=3)
I("smoked_salmon", "Smoked salmon", "meat", 15179, {}, (4, "oz", "4 oz pack"), 7.99, "365 smoked atlantic salmon 4 oz", ["smoked salmon", "smoked sockeye", "lox"], shelf=10)
I("tofu_firm", "Firm tofu", "dairy", 16426, {}, (14, "oz", "14 oz block"), 2.29, "365 organic firm tofu 14 oz", ["tofu"], shelf=10)
I("tuna_can", "Tuna, canned", "pantry", 15121, {"can": 113}, (1, "can", "5 oz can"), 1.99, "365 skipjack tuna in water 5 oz", ["tuna"], shelf=365)

# ---------------- Dairy, eggs & deli ----------------
I("butter", "Butter", "dairy", 1001, {"cup": 227, "tbsp": 14.2, "tsp": 4.7}, (16, "oz", "1 lb (4 sticks)"), 5.99, "365 salted butter 1 lb", ["butter"], ["peanut", "almond", "nut butter", "cookie"], costco=(4, "lb", "Kirkland 4 lb", 13.99), shelf=60)
I("caesar_dressing", "Caesar dressing", "condiments", 43015, {"cup": 235}, (12, "oz", "12 oz bottle"), 4.49, "caesar dressing refrigerated", ["caesar"], shelf=60)
I("cheddar", "Cheddar cheese", "dairy", 1009, {"cup": 113, "slice": 21}, (8, "oz", "8 oz block"), 4.49, "365 sharp cheddar cheese 8 oz", ["cheddar"], costco=(2, "lb", "Tillamook 2 lb", 11.99), shelf=30)
I("cheese_mexican", "Mexican blend cheese, shredded", "dairy", 1251, {"cup": 113}, (8, "oz", "8 oz bag"), 4.29, "365 shredded mexican blend cheese", ["mexican blend", "shredded cheese"], shelf=21)
I("cheese_swiss", "Swiss cheese, sliced", "dairy", 1040, {"slice": 21}, (6, "oz", "6 oz pack"), 4.99, "365 sliced swiss cheese", ["swiss"], ["lacey swiss"], shelf=21)
I("ricotta", "Ricotta, whole milk", "dairy", 1036, {"cup": 246}, (15, "oz", "15 oz tub"), 4.99, "365 whole milk ricotta 15 oz", ["ricotta"], ["ravioli", "part skim"], shelf=10)
I("cream_cheese", "Cream cheese", "dairy", 1017, {"cup": 232}, (8, "oz", "8 oz block"), 2.99, "365 cream cheese 8 oz", ["cream cheese"], shelf=30)
I("egg", "Eggs", "dairy", 1123, {"each": 50}, (12, "each", "dozen"), 4.99, "365 organic large brown eggs dozen", ["eggs"], ["eggplant", "nog"], costco=(24, "each", "2 dozen", 7.99), shelf=28)
I("feta", "Feta, crumbled", "dairy", 1019, {"cup": 150}, (6, "oz", "6 oz tub"), 4.49, "365 crumbled feta cheese", ["feta"], shelf=21)
I("fresh_mozzarella", "Fresh mozzarella", "dairy", 1026, {"cup": 132}, (8, "oz", "8 oz ball"), 4.99, "365 fresh mozzarella ball 8 oz", ["fresh mozzarella"], shelf=10)
I("greek_yogurt", "Greek yogurt, plain", "dairy", 1293, {"cup": 227}, (32, "oz", "32 oz tub"), 5.99, "365 plain whole milk greek yogurt 32 oz", ["greek yogurt"], shelf=21)
I("heavy_cream", "Heavy cream", "dairy", 1053, {"cup": 238}, (16, "fl_oz", "1 pint"), 4.49, "365 organic heavy whipping cream pint", ["heavy cream", "whipping cream"], shelf=14)
I("hummus", "Hummus", "dairy", 16158, {"cup": 246}, (10, "oz", "10 oz tub"), 3.99, "365 original hummus", ["hummus"], shelf=10)
I("milk", "Milk", "dairy", 1077, {"cup": 244}, (64, "fl_oz", "half gallon"), 3.79, "365 organic whole milk half gallon", ["milk"], ["oat", "almond", "coconut", "chocolate", "condensed", "evaporated"], shelf=10)
I("mozzarella_shredded", "Mozzarella, shredded", "dairy", 1271, {"cup": 113}, (8, "oz", "8 oz bag"), 4.29, "365 shredded mozzarella cheese", ["shredded mozzarella", "mozzarella"], ["fresh"], shelf=21)
I("parmesan", "Parmesan, grated", "dairy", 1032, {"cup": 100}, (5, "oz", "5 oz wedge/tub"), 5.99, "365 grated parmesan cheese", ["parmesan", "parmigiano"], costco=(24, "oz", "Kirkland Parmigiano 1.5 lb", 17.99), shelf=60)
I("pesto", "Basil pesto", "dairy", 6626, {"cup": 256}, (6, "oz", "6 oz tub"), 5.99, "365 basil pesto refrigerated", ["pesto"], shelf=14)
I("sour_cream", "Sour cream", "dairy", 1056, {"cup": 230}, (16, "oz", "16 oz tub"), 2.99, "365 sour cream 16 oz", ["sour cream"], shelf=21)
I("tortellini", "Cheese tortellini, fresh", "dairy", 22901, {"pkg": 255}, (1, "pkg", "9 oz package"), 4.99, "cheese tortellini refrigerated 9 oz", ["tortellini"], shelf=21)

# ---------------- Bakery & tortillas ----------------
I("bagel", "Bagels", "bakery", 18001, {"each": 105}, (6, "each", "6-pack"), 4.99, "plain bagels 6 count", ["bagel"], shelf=5)
I("baguette", "Baguette", "bakery", 18029, {"each": 250}, (1, "each", "loaf"), 2.99, "whole foods baguette", ["baguette"], shelf=2)
I("burger_bun", "Burger buns", "bakery", 18350, {"each": 55}, (8, "each", "8-pack"), 3.99, "365 hamburger buns", ["burger bun", "hamburger bun", "brioche bun"], shelf=6)
I("ciabatta", "Ciabatta rolls", "bakery", 18033, {"each": 85}, (4, "each", "4-pack"), 4.99, "ciabatta rolls", ["ciabatta"], shelf=3)
I("english_muffin", "English muffins", "bakery", 18258, {"each": 57}, (6, "each", "6-pack"), 3.49, "365 english muffins", ["english muffin"], shelf=7)
I("hawaiian_roll", "Hawaiian sweet rolls", "bakery", 28348, {"each": 28}, (12, "each", "12-pack"), 4.99, "hawaiian sweet rolls 12 count", ["hawaiian", "sweet roll"], shelf=6)
I("naan", "Naan", "bakery", 28307, {"each": 90}, (4, "each", "4-pack"), 4.99, "naan flatbread", ["naan"], shelf=7)
I("pita", "Pita bread", "bakery", 18041, {"each": 60}, (6, "each", "6-pack"), 3.49, "pita bread white", ["pita"], ["chips"], shelf=6)
I("sandwich_bread", "Whole wheat sandwich bread", "bakery", 18075, {"slice": 32}, (20, "slice", "24 oz loaf"), 3.99, "365 whole wheat sandwich bread", ["sandwich bread", "wheat bread"], shelf=7)
I("tortilla_corn", "Corn tortillas", "bakery", 18363, {"each": 26}, (12, "each", "12-pack"), 2.99, "365 organic corn tortillas", ["corn tortilla"], ["chips"], shelf=14)
I("tortilla_flour", "Flour tortillas", "bakery", 18364, {"each": 50}, (8, "each", "8-pack"), 3.49, "365 flour tortillas 8 count", ["flour tortilla"], shelf=14)
I("tortilla_chips", "Tortilla chips", "pantry", 19056, {"cup": 28}, (12, "oz", "12 oz bag"), 3.49, "365 tortilla chips", ["tortilla chips"], shelf=60)

# ---------------- Pantry ----------------
I("almonds_sliced", "Sliced almonds", "pantry", 12063, {"cup": 92}, (8, "oz", "8 oz bag"), 6.99, "365 sliced almonds", ["almond"], ["milk", "butter"], shelf=180)
I("vegetable_broth", "Vegetable broth", "pantry", 6700, {"cup": 240}, (32, "fl_oz", "32 oz carton"), 2.99, "365 organic vegetable broth 32 oz", ["vegetable broth"], shelf=365)
I("beef_broth", "Beef broth", "pantry", 6008, {"cup": 240}, (32, "fl_oz", "32 oz carton"), 3.29, "365 organic beef broth 32 oz", ["beef broth"], shelf=365)
I("black_beans", "Black beans", "pantry", 16018, {"can": 255, "cup": 172}, (1, "can", "15 oz can"), 1.29, "365 organic black beans 15 oz", ["black beans"], costco=(8, "can", "8-pack cans", 9.99), shelf=730)
I("cannellini_beans", "Cannellini beans", "pantry", 16051, {"can": 255}, (1, "can", "15 oz can"), 1.29, "365 organic cannellini beans 15 oz", ["cannellini", "white beans"], shelf=730)
I("capers", "Capers", "condiments", 2054, {"cup": 136}, (3.5, "oz", "3.5 oz jar"), 3.99, "capers jar", ["capers"], shelf=365)
I("chicken_broth", "Chicken broth", "pantry", 6194, {"cup": 240}, (32, "fl_oz", "32 oz carton"), 2.99, "365 organic chicken broth 32 oz", ["chicken broth"], costco=(192, "fl_oz", "6 x 32 oz cartons", 11.99), shelf=365)
I("chickpeas", "Chickpeas", "pantry", 16358, {"can": 255, "cup": 164}, (1, "can", "15 oz can"), 1.29, "365 organic garbanzo beans 15 oz", ["chickpea", "garbanzo"], shelf=730)
I("coconut_milk", "Coconut milk", "pantry", 12118, {"can": 400, "cup": 240}, (1, "can", "13.5 oz can"), 2.49, "365 organic coconut milk 13.5 oz", ["coconut milk"], shelf=730)
I("couscous", "Couscous", "pantry", 20028, {"cup": 173}, (10, "oz", "10 oz box"), 2.99, "couscous plain", ["couscous"], shelf=365)
I("crushed_tomato", "Crushed tomatoes", "pantry", 11693, {"can": 794}, (1, "can", "28 oz can"), 2.79, "365 organic crushed tomatoes 28 oz", ["crushed tomatoes"], shelf=730)
I("diced_tomato", "Diced tomatoes", "pantry", 11531, {"can": 411}, (1, "can", "14.5 oz can"), 1.69, "365 organic diced tomatoes 14.5 oz", ["diced tomatoes"], shelf=730)
I("egg_noodles", "Egg noodles", "pantry", 20109, {}, (12, "oz", "12 oz bag"), 2.99, "egg noodles 12 oz", ["egg noodles"], shelf=365)
I("gnocchi", "Potato gnocchi", "pantry", [(11367, 0.69), (20081, 0.30), (2047, 0.008)], {"pkg": 500}, (1, "pkg", "17.6 oz package"), 3.49, "potato gnocchi shelf stable", ["gnocchi"], shelf=365)
I("kalamata_olives", "Kalamata olives", "condiments", 9193, {"cup": 135}, (6, "oz", "6 oz jar (drained)"), 4.49, "365 pitted kalamata olives", ["kalamata", "olives"], shelf=180)
I("kidney_beans", "Kidney beans", "pantry", 16145, {"can": 255}, (1, "can", "15 oz can"), 1.29, "365 organic kidney beans 15 oz", ["kidney beans"], shelf=730)
I("lo_mein", "Lo mein noodles", "pantry", 20109, {}, (8, "oz", "8 oz pack"), 3.49, "lo mein noodles", ["lo mein", "chow mein"], shelf=365)
I("marinara", "Marinara sauce", "pantry", 6931, {"cup": 250, "jar": 680}, (1, "jar", "24 oz jar"), 3.99, "365 organic marinara pasta sauce 25 oz", ["marinara", "pasta sauce"], shelf=365)
I("pasta_short", "Short pasta (elbows/rotini)", "pantry", 20120, {}, (16, "oz", "1 lb box"), 1.69, "365 organic elbow pasta", ["elbow", "rotini", "macaroni"], shelf=730)
I("peanut_butter", "Peanut butter", "pantry", 16398, {"cup": 258}, (16, "oz", "16 oz jar"), 3.99, "365 creamy peanut butter", ["peanut butter"], ["cup", "pie", "cookie"], costco=(56, "oz", "2-pack 28 oz", 11.99), shelf=180)
I("orzo", "Orzo", "pantry", 20120, {"cup": 170}, (16, "oz", "1 lb box"), 3.49, "365 organic orzo 16 oz", ["orzo"], shelf=730)
I("penne", "Penne", "pantry", 20120, {}, (16, "oz", "1 lb box"), 1.69, "365 organic penne rigate", ["penne"], shelf=730)
I("quinoa", "Quinoa", "pantry", 20035, {"cup": 170}, (16, "oz", "16 oz bag"), 4.99, "365 organic quinoa", ["quinoa"], costco=(4.5, "lb", "Kirkland 4.5 lb", 11.99), shelf=365)
I("red_lentils", "Red lentils", "pantry", 16144, {"cup": 192}, (16, "oz", "1 lb bag"), 3.49, "365 organic red lentils", ["lentil"], shelf=365)
I("rice_white", "Jasmine rice", "pantry", 20044, {"cup": 185}, (2, "lb", "2 lb bag"), 4.99, "365 organic jasmine rice 2 lb", ["jasmine rice", "basmati rice", "white rice"], costco=(25, "lb", "25 lb bag", 22.99), shelf=730)
I("salsa", "Salsa", "condiments", 6164, {"cup": 259}, (16, "oz", "16 oz jar"), 3.49, "365 medium salsa", ["salsa"], shelf=60)
I("spaghetti", "Spaghetti", "pantry", 20120, {}, (16, "oz", "1 lb box"), 1.69, "365 organic spaghetti", ["spaghetti"], shelf=730)
I("sun_dried_tomato", "Sun-dried tomatoes in oil", "condiments", 11956, {"cup": 110}, (8.5, "oz", "8.5 oz jar"), 5.99, "sun dried tomatoes in olive oil", ["sun-dried", "sun dried"], shelf=180)
I("tomato_paste", "Tomato paste", "pantry", 11546, {"tbsp": 16}, (6, "oz", "6 oz can"), 1.29, "365 organic tomato paste", ["tomato paste"], shelf=730)
I("tomato_sauce", "Tomato sauce", "pantry", 11549, {"can": 425}, (1, "can", "15 oz can"), 1.49, "365 organic tomato sauce 15 oz", ["tomato sauce"], shelf=730)

# ---------------- Oils, vinegars, sauces (staples) ----------------
I("apple_cider_vinegar", "Apple cider vinegar", "condiments", 2048, {"tbsp": 15}, (16, "fl_oz", "16 oz bottle"), 3.49, "365 apple cider vinegar", staple=True, shelf=730)
I("balsamic", "Balsamic vinegar", "condiments", 2069, {"tbsp": 16}, (8.5, "fl_oz", "8.5 oz bottle"), 4.99, "365 balsamic vinegar", staple=True, shelf=730)
I("dijon", "Dijon mustard", "condiments", 2046, {"tbsp": 15, "tsp": 5}, (8, "oz", "8 oz jar"), 2.99, "365 dijon mustard", staple=True, shelf=365)
I("hoisin", "Hoisin sauce", "condiments", 6175, {"tbsp": 16}, (8.5, "oz", "8.5 oz jar"), 3.99, "hoisin sauce", staple=True, shelf=365)
I("honey", "Honey", "condiments", 19296, {"cup": 339, "tbsp": 21}, (16, "oz", "16 oz jar"), 7.99, "365 honey", ["honey"], staple=True, costco=(48, "oz", "Kirkland 3 lb", 14.99), shelf=730)
I("ketchup", "Ketchup", "condiments", 11935, {"tbsp": 17}, (20, "oz", "20 oz bottle"), 2.99, "365 organic ketchup", staple=True, shelf=365)
I("maple_syrup", "Maple syrup", "condiments", 19353, {"tbsp": 20, "cup": 315}, (12, "fl_oz", "12 oz bottle"), 8.99, "365 organic maple syrup", ["maple syrup"], staple=True, costco=(33.8, "fl_oz", "Kirkland 1 L", 15.99), shelf=365)
I("mayo", "Mayonnaise", "condiments", 4025, {"cup": 220, "tbsp": 13.8}, (16, "oz", "16 oz jar"), 4.49, "365 organic mayonnaise", staple=True, shelf=180)
I("olive_oil", "Extra-virgin olive oil", "condiments", 4053, {"cup": 216, "tbsp": 13.5}, (33.8, "fl_oz", "1 L bottle"), 10.99, "365 extra virgin olive oil 1 liter", ["olive oil"], staple=True, store="costco", costco=(67.6, "fl_oz", "Kirkland EVOO 2 L", 18.99), shelf=365)
I("red_wine_vinegar", "Red wine vinegar", "condiments", 2068, {"tbsp": 15}, (16, "fl_oz", "16 oz bottle"), 3.49, "365 red wine vinegar", staple=True, shelf=730)
I("rice_vinegar", "Rice vinegar", "condiments", 2053, {"tbsp": 15}, (12, "fl_oz", "12 oz bottle"), 3.49, "rice vinegar unseasoned", staple=True, shelf=730)
I("sesame_oil", "Toasted sesame oil", "condiments", 4058, {"tbsp": 13.6, "tsp": 4.5}, (5, "fl_oz", "5 oz bottle"), 4.99, "toasted sesame oil", staple=True, shelf=365)
I("soy_sauce", "Soy sauce (low sodium)", "condiments", 16424, {"cup": 255, "tbsp": 16}, (10, "fl_oz", "10 oz bottle"), 3.49, "reduced sodium soy sauce", staple=True, shelf=730)
I("sriracha", "Sriracha", "condiments", 6631, {"tsp": 6}, (17, "oz", "17 oz bottle"), 4.49, "sriracha hot chili sauce", staple=True, shelf=365)
I("vegetable_oil", "Avocado oil", "condiments", 4581, {"tbsp": 14, "cup": 218}, (16.9, "fl_oz", "500 ml bottle"), 8.99, "365 avocado oil", ["avocado oil"], staple=True, store="costco", costco=(67.6, "fl_oz", "Chosen Foods 2 L", 15.99), shelf=365)
I("worcestershire", "Worcestershire sauce", "condiments", 6971, {"tbsp": 17}, (10, "fl_oz", "10 oz bottle"), 3.49, "worcestershire sauce", staple=True, shelf=730)

# ---------------- Frozen ----------------
I("corn_frozen", "Frozen corn", "frozen", 11178, {"cup": 136}, (16, "oz", "16 oz bag"), 2.29, "365 organic frozen sweet corn", ["frozen corn", "sweet corn"], shelf=180)
I("edamame_frozen", "Frozen shelled edamame", "frozen", 11211, {"cup": 155}, (12, "oz", "12 oz bag"), 2.99, "365 organic frozen shelled edamame", ["edamame"], shelf=180)
I("peas_frozen", "Frozen peas", "frozen", 11312, {"cup": 134}, (16, "oz", "16 oz bag"), 2.29, "365 organic frozen peas", ["peas"], ["snap", "chick", "pea protein"], shelf=180)
I("rice_frozen", "Frozen cooked jasmine rice", "frozen", 20045, {"cup": 160}, (20, "oz", "20 oz bag"), 4.49, "365 frozen organic jasmine rice", ["frozen rice"], shelf=180)

# ---------------- Spices & baking (staples) ----------------
SP = dict(staple=True, shelf=730)
I("black_pepper", "Black pepper", "spices", 2030, {"tsp": 2.3}, (2, "oz", "jar"), 4.99, "365 ground black pepper", **SP)
I("brown_sugar", "Brown sugar", "spices", 19334, {"cup": 220, "tbsp": 13.8, "tsp": 4.6}, (32, "oz", "2 lb bag"), 3.49, "365 organic brown sugar", **SP)
I("chili_powder", "Chili powder", "spices", 2009, {"tsp": 2.7, "tbsp": 8}, (2, "oz", "jar"), 3.99, "365 chili powder", **SP)
I("cornstarch", "Cornstarch", "spices", 20027, {"tbsp": 8}, (16, "oz", "box"), 2.99, "organic cornstarch", **SP)
I("cumin", "Ground cumin", "spices", 2014, {"tsp": 2.1}, (2, "oz", "jar"), 3.99, "365 ground cumin", **SP)
I("curry_powder", "Curry powder", "spices", 2015, {"tbsp": 6.3}, (2, "oz", "jar"), 4.49, "curry powder", **SP)
I("dill_dried", "Dried dill", "spices", 2017, {"tsp": 1}, (0.7, "oz", "jar"), 3.99, "dried dill weed", **SP)
I("flour", "All-purpose flour", "spices", 20081, {"cup": 125, "tbsp": 7.8}, (5, "lb", "5 lb bag"), 4.49, "365 all purpose flour", **SP)
I("garam_masala", "Garam masala", "spices", 2015, {"tsp": 2}, (2, "oz", "jar"), 5.49, "garam masala", **SP)
I("garlic_powder", "Garlic powder", "spices", 2020, {"tsp": 3.1}, (2.5, "oz", "jar"), 3.99, "365 garlic powder", **SP)
I("italian_seasoning", "Italian seasoning", "spices", 2027, {"tsp": 1}, (1, "oz", "jar"), 3.99, "365 italian seasoning", **SP)
I("onion_powder", "Onion powder", "spices", 2026, {"tsp": 2.4}, (2, "oz", "jar"), 3.99, "365 onion powder", **SP)
I("oregano", "Dried oregano", "spices", 2027, {"tsp": 1}, (0.75, "oz", "jar"), 3.49, "365 dried oregano", **SP)
I("panko", "Panko breadcrumbs", "pantry", 18079, {"cup": 60}, (8, "oz", "8 oz box"), 2.99, "panko bread crumbs", ["panko"], shelf=365)
I("paprika", "Paprika", "spices", 2028, {"tsp": 2.3}, (2, "oz", "jar"), 3.99, "365 paprika", **SP)
I("red_pepper_flakes", "Red pepper flakes", "spices", 2031, {"tsp": 1.8}, (1.5, "oz", "jar"), 3.99, "crushed red pepper flakes", **SP)
I("salt", "Salt", "spices", 2047, {"tsp": 6}, (26, "oz", "container"), 2.49, "365 sea salt", **SP)
I("sesame_seeds", "Sesame seeds", "spices", 12023, {"tsp": 2.8}, (2, "oz", "jar"), 3.99, "sesame seeds", **SP)
I("smoked_paprika", "Smoked paprika", "spices", 2028, {"tsp": 2.3}, (2, "oz", "jar"), 4.99, "smoked paprika", **SP)
I("sugar", "Sugar", "spices", 19335, {"cup": 200, "tsp": 4.2}, (4, "lb", "4 lb bag"), 3.99, "365 organic cane sugar", **SP)
I("thyme", "Dried thyme", "spices", 2042, {"tsp": 1}, (0.75, "oz", "jar"), 3.49, "dried thyme", **SP)
I("turmeric", "Ground turmeric", "spices", 2043, {"tsp": 3}, (2, "oz", "jar"), 3.99, "ground turmeric", **SP)

# ---------------- Free ----------------
I("water", "Water", "pantry", None, {"cup": 237, "tbsp": 15}, free=True)
