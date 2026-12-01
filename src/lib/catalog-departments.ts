const departmentPatterns = [
  ["tents", /\b(?:tents?|tarps?|bivv?(?:y|ies)|canop(?:y|ies)|gazebos?|(?:sun|beach) shelters?)\b|چادر|تارپ|بیواک/i],
  ["sleeping-bags", /\b(?:sleeping (?:bags?(?:\s+liners?)?|pads?|mats?|quilts?)|camp(?:ing)? (?:beds?|cots?|mattresses|pillows?)|air ?beds?|air mattresses|self[- ]inflating mats?|foam pads?|inflatable pillows?)\b|کیسه[‌ ]?خواب|زیرانداز|تشک بادی|تشک کمپ|تخت کمپ/i],
  ["backpacks", /\b(?:backpacks?|rucksacks?|daypacks?|hydration (?:packs?|bladders?)|duff(?:el|le) bags?|(?:waist|hip) packs?|(?:trekking|hiking|walking) poles?|climbing (?:harness(?:es)?|helmets?|ropes?)|carabiners?|crampons?|ice axes?)\b|کوله[‌ ]?پشتی|باتوم کوه|عصای کوه|(?<![\u0600-\u06ff])کوله(?![\u0600-\u06ff])/i],
  ["furniture", /\b(?:(?:camp(?:ing)?|fold(?:ing|able|[ -]up)|picnic|portable|outdoor|director'?s?|moon)\s+(?:[\w'&-]+\s+){0,2}(?:chairs?|tables?|stools?|loungers?|benches?|recliners?)|hammocks?)\b|صندلی کمپ|صندلی تاشو|میز تاشو|میز کمپ|بانوج|ننو/i],
  ["kitchen", /\b(?:stoves?|campstoves?|grills?|cookware|cook ?sets?|cooking sets?|mess kits?|kettles?|camping (?:frying )?pans?|camping pots?|skillets?|flasks?|thermos(?:es)?|water (?:bottles?|filters?|purifiers?|containers?|carriers?|jugs?|tanks?)|jerry ?cans?|canteens?|insulated (?:bottles?|mugs?)|camping (?:mugs?|cups?|utensils?)|coffee makers?|percolators?)\b|سرشعله|اجاق کمپ|فلاسک|قمقمه|ظرف آب|کتری کمپ|قابلمه کمپ/i],
  ["coolers", /\b(?:coolers?|cool ?boxes?|cooler bags?|ice ?boxes?|ice chests?|(?:camp(?:ing)?|portable|car|12v) fridges?|portable freezers?)\b|کول[‌ ]?باکس|یخچال سفری|کلمن|یخدان/i],
  ["lighting", /\b(?:head ?lamps?|headlights?|lanterns?|flashlights?|torches|bivouac lamps?|(?:camp(?:ing)?|multi[ -]purpose|portable|rechargeable|tent|string) (?:lamps?|lights?))\b|هدلایت|هدلامپ|فانوس|چراغ کمپ|چراغ قوه|چراغ پیشانی/i],
  ["water", /\b(?:paddle[ -]?boards?|stand[ -]up paddle(?:board(?:ing)?|\sboard(?:ing)?)?|kayaks?|canoes?|dry bags?|wet bags?|life jackets?|swim vests?|inflatable boats?|(?:kayak|sup) paddles?|water shoes?)\b|کایاک|پدل[‌ ]?برد|کیسه ضدآب|کیف ضدآب|جلیقه نجات/i],
  ["apparel", /\b(?:(?:hiking|trekking|outdoor|trail|waterproof|insulated|rain|climbing|mountaineering|winter|alpine|fleece|down|softshell|hardshell|gore-?tex|gtx)\s+(?:[\w'&-]+\s+){0,3}(?:shoes?|boots?|sandals?|sneakers?|footwear|(?<!life\s)jackets?|shells?|pants|trousers|shorts|vests?|parkas?|runners?|gloves?)|trail running shoes?|windbreakers?|ponchos?|gaiters?|(?:hiking|trekking|thermal|merino)?\s*socks)\b|کفش کوه|کفش ترکینگ|کفش طبیعت|پوتین کوه|کاپشن|بادگیر|پانچو|شلوار کوه/i],
  ["power", /\b(?:power ?banks?|power stations?|solar panels?|solar chargers?|travel adapters?|binoculars?|monoculars?|compass(?:es)?|walkie[- ]talkies?|two[- ]way radios?|multi[- ]?tools?|first[- ]aid kits?|fire starters?|(?:camp(?:ing)?|portable) fans?)\b|پاور[‌ ]?بانک|پاور استیشن|پنل خورشیدی|دوربین دوچشمی|قطب[‌ ]?نما/i],
] as const;

export function catalogDepartment(title: string, breadcrumbs: string[] = []) {
  for (const text of [title, ...breadcrumbs.slice().reverse()]) {
    let firstMatch = Infinity;
    let departmentId: string | undefined;
    for (const [id, pattern] of departmentPatterns) {
      const match = pattern.exec(text);
      if (match && match.index < firstMatch) {
        firstMatch = match.index;
        departmentId = id;
      }
    }
    if (departmentId) return departmentId;
  }
}
