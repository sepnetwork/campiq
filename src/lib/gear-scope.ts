import { catalogDepartment } from "./catalog-departments";

const NON_GEAR = /\b(?:digital (?:download|file|product)|instant download|printables?|e-?books?|paperback|hardcover|audiobooks?|guidebooks?|kindle edition|books?|checklists?|check lists?|pack(?:ing)? lists?|planners?|journals?|notebooks?|itinerar(?:y|ies)|pdfs?|word documents?|manuals?|buying guides?|gift cards?|stock photos?|logos?|templates?|stickers?|wall art|posters?|puzzles?|tour packages?|decor(?:ations?)?|packliste|reise(?:führer|planer)|ratgeber|druckvorlage)\b|کتاب|پی[‌ ]?دی[‌ ]?اف|چک[‌ ]?لیست|لیست بسته[‌ ]?بندی|فایل دانلودی|بستهٔ سفر/i;

const GEAR_ITEM = /\b(?:tents?|tarps?|bivv?y|guy ?lines?|trekking poles?|hiking poles?|sleeping bags?|sleeping (?:mats?|pads?|quilts?)|camp(?:ing)? (?:bedding|cots?|chairs?|tables?|stoves?|grills?|beds?|showers?|toilets?)|air (?:beds?|mattress(?:es)?)|footprints?|tent stakes?|tent pegs?|backpacks?|rucksacks?|daypacks?|hydration (?:packs?|bladders?)|dry bags?|head ?lamps?|lanterns?|flashlights?|torches|campstoves?|stoves?|cookware|kettles?|cooksets?|mess kits?|fire starters?|camping utensils?|water (?:filters?|purifiers?|containers?|carriers?|bottles?|cans?)|jerry ?cans?|canteens?|flasks?|thermos(?:es)?|coolers?|ice ?boxes?|camp(?:ing)? fridges?|power banks?|power stations?|solar panels?|solar chargers?|hammocks?|mosquito nets?|first[ -]aid kits?|compass(?:es)?|binoculars?|multi[ -]?tools?|hiking boots?|trekking boots?|trail (?:shoes?|runners?)|rain (?:jackets?|shells?)|socks|ponchos?|gaiters?|crampons?|ice axe(?:s)?|climbing (?:harness(?:es)?|shoes?|ropes?|helmets?)|carabiners?|kayaks?|canoes?|paddles?|paddle ?boards?|life jackets?|roof(?:top)? racks?|recovery boards?|tow straps?|winch(?:es)?|camp(?:ing)? (?:gear (?:set|kit|bundle)|equipment (?:set|kit)|kits?)|folding (?:chairs?|tables?|stools?)|(?:windproof|waterproof|insulated) (?:jacket|trousers|boots?|shell)|[a-z]*(?:zelt|rucksack|schlafsack|isomatte|stirnlampe|campingkocher|kühlbox)|campingstuhl|campingtisch)\b|چادر|کیسه[‌ ]?خواب|زیرانداز|کوله[‌ ]?پشتی|هدلایت|سرشعله|اجاق کمپ|فانوس|فلاسک|قمقمه|ظرف آب|صندلی کمپ|کایاک/i;

export function isOutdoorGearListing(title: string, knownDepartment = false): boolean {
  return !NON_GEAR.test(title) && (
    knownDepartment || Boolean(catalogDepartment(title)) || GEAR_ITEM.test(title) ||
    /\b(?:hiking|trekking|outdoor) (?:shoes?|jackets?|pants|trousers)|\b(?:camping (?:mattress(?:es)?|pots?|cookware)|water (?:jugs?|tanks?)|wasserkanister)\b/i.test(title)
  );
}

export function isOutdoorGearQuery(query: string): boolean {
  return isOutdoorGearListing(query)
    || (!NON_GEAR.test(query) && /\b(?:camping gear|outdoor gear|camping equipment)\b/i.test(query));
}

const TRIP_GEAR_PATTERNS = {
  shelter: /\btents?\b|\b[a-z]*zelt\b|چادر/i,
  sleep: /\b(?:sleeping|camping) (?:mats?|pads?|(?:air )?mattress(?:es)?)\b|\b[a-z]*isomatte\b|زیرانداز/i,
  lighting: /\bhead ?lamps?\b|\b[a-z]*stirnlampe\b|هدلایت/i,
  water: /\bwater (?:containers?|carriers?|cans?|jugs?|tanks?)\b|\bjerry ?cans?\b|wasserkanister|ظرف آب/i,
};

export type TripGearKind = keyof typeof TRIP_GEAR_PATTERNS;

export function matchesTripGear(title: string, kind: TripGearKind): boolean {
  if (kind === "shelter" && /\btent (?:poles?|stakes?|pegs?|repair kits?|footprints?|guylines?)\b/i.test(title)) return false;
  return TRIP_GEAR_PATTERNS[kind].test(title);
}
