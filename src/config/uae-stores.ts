import type { ActivityGateway, ActivitySlug, DepartmentInfo, UaeStoreConfig, UaeStoreId } from "@/types/product";

export const DECATLON_SHELF_QUERY = "hiking backpack camping";
export const CAMPING_SHELF_QUERY = "camping tent sleeping bag";
export const OVERLAND_SHELF_QUERY = "camping chair cooler table";

export const UAE_STORES: UaeStoreConfig[] = [
  {
    id: "adventurehq",
    name: "Adventure HQ",
    domain: "adventurehq.ae",
    roleFa: "مرجع تخصصی تجهیزات Outdoor",
    priority: "very-high",
    priorityLabelFa: "اولویت بسیار بالا",
    rank: 1,
    directConnector: "shopify",
    baseUrl: "https://adventurehq.ae",
  },
  {
    id: "decathlon",
    name: "Decathlon UAE",
    domain: "decathlon.ae",
    roleFa: "تجهیزات اقتصادی و میان‌رده",
    priority: "very-high",
    priorityLabelFa: "اولویت بسیار بالا",
    rank: 2,
    directConnector: "shopify",
    baseUrl: "https://decathlon.ae",
  },
  {
    id: "amazon",
    name: "Amazon UAE",
    domain: "amazon.ae",
    roleFa: "تنوع و تخفیف",
    priority: "very-high",
    priorityLabelFa: "اولویت بسیار بالا",
    rank: 3,
    directConnector: "web-search",
    baseUrl: "https://www.amazon.ae",
  },
  {
    id: "noon",
    name: "Noon",
    domain: "noon.com/uae-en",
    roleFa: "مقایسه قیمت و تخفیف",
    priority: "high",
    priorityLabelFa: "اولویت بالا",
    rank: 4,
    directConnector: "web-search",
    baseUrl: "https://www.noon.com/uae-en",
  },
  {
    id: "ace",
    name: "ACE UAE",
    domain: "aceuae.com",
    roleFa: "تجهیزات کمپ و آشپزی",
    priority: "high",
    priorityLabelFa: "اولویت بالا",
    rank: 5,
    directConnector: "web-search",
    baseUrl: "https://www.aceuae.com",
  },
  {
    id: "dragonmart",
    name: "Dragon Mart",
    domain: "dragonmart.ae",
    roleFa: "محصولات چینی و اقتصادی",
    priority: "high",
    priorityLabelFa: "اولویت بالا",
    rank: 6,
    directConnector: "web-search",
    baseUrl: "https://www.dragonmart.ae",
  },
  {
    id: "sssports",
    name: "Sun & Sand Sports",
    domain: "en-ae.sssports.com",
    roleFa: "کفش، لباس و اکسسوری",
    priority: "medium",
    priorityLabelFa: "اولویت متوسط",
    rank: 7,
    directConnector: "web-search",
    baseUrl: "https://en-ae.sssports.com",
  },
  {
    id: "sharafdg",
    name: "Sharaf DG",
    domain: "uae.sharafdg.com",
    roleFa: "گجت‌ها و تجهیزات الکترونیکی سفر",
    priority: "medium",
    priorityLabelFa: "اولویت متوسط",
    rank: 8,
    directConnector: "web-search",
    baseUrl: "https://uae.sharafdg.com",
  },
  {
    id: "carrefour",
    name: "Carrefour UAE",
    domain: "carrefouruae.com",
    roleFa: "تجهیزات عمومی و اقتصادی",
    priority: "medium",
    priorityLabelFa: "اولویت متوسط",
    rank: 9,
    directConnector: "web-search",
    baseUrl: "https://www.carrefouruae.com",
  },
];

export const UAE_STORE_MAP: Record<UaeStoreId, UaeStoreConfig> = UAE_STORES.reduce(
  (acc, store) => {
    acc[store.id] = store;
    return acc;
  },
  {} as Record<UaeStoreId, UaeStoreConfig>
);

export const ACTIVITY_GATEWAYS: ActivityGateway[] = [
  {
    slug: "camping",
    indexLabel: "۰۱",
    title: "کمپینگ و شب‌مانی",
    subtitle: "چادرهای چندنفره، کیسه‌خواب، زیرانداز و نورپردازی کمپ",
    searchQuery: CAMPING_SHELF_QUERY,
    englishLabel: "CAMPING",
  },
  {
    slug: "mountaineering",
    indexLabel: "۰۲",
    title: "کوهنوردی و ارتفاع",
    subtitle: "کوله‌پشتی پیمایش، کفش ترکینگ، کاپشن ضدآب و تجهیزات فنی",
    searchQuery: "trekking backpack hiking jacket",
    englishLabel: "ALPINE & TREK",
  },
  {
    slug: "overland",
    indexLabel: "۰۳",
    title: "آفرود و کمپ خودرویی",
    subtitle: "میز و صندلی تاشو، یخچال سفری، سایبان و تجهیزات مسیر",
    searchQuery: OVERLAND_SHELF_QUERY,
    englishLabel: "OVERLAND",
  },
  {
    slug: "kitchen-power",
    indexLabel: "۰۴",
    title: "آشپزی و برق سفر",
    subtitle: "سرشعله، ظروف کمپینگ، فلاسک و پاور استیشن خورشیدی",
    searchQuery: "camping stove lantern cookware",
    englishLabel: "KITCHEN & POWER",
  },
  {
    slug: "water-sports",
    indexLabel: "۰۵",
    title: "تفریحات آبی",
    subtitle: "پدل برد، کایاک بادی، کیف ضدآب و تجهیزات ساحل و دریاچه",
    searchQuery: "kayak paddle board dry bag",
    englishLabel: "WATER SPORTS",
  },
];

export const DEPARTMENTS: DepartmentInfo[] = [
  { id: "tents", title: "چادر", query: "camping tent", seedQueries: ["camping tent"], iconName: "Tent" },
  { id: "sleeping-bags", title: "کیسه‌خواب", query: "sleeping bag", seedQueries: ["sleeping bag", "sleeping mat"], iconName: "MoonStars" },
  { id: "backpacks", title: "کوله‌پشتی", query: "hiking backpack", seedQueries: ["hiking backpack"], iconName: "Backpack" },
  { id: "furniture", title: "صندلی و میز", query: "camping chair", seedQueries: ["camping chair", "camping table"], iconName: "Armchair" },
  { id: "kitchen", title: "آشپزی کمپ", query: "camping stove", seedQueries: ["camping stove", "camping cookware"], iconName: "Flame" },
  { id: "coolers", title: "یخچال و کول‌باکس", query: "cooler box", seedQueries: ["cooler box"], iconName: "Snowflake" },
  { id: "lighting", title: "روشنایی", query: "camping lantern", seedQueries: ["camping lantern", "camping headlamp"], iconName: "Flashlight" },
  { id: "apparel", title: "کفش و پوشاک", query: "hiking boots", seedQueries: ["hiking boots", "hiking shoes", "hiking jacket"], iconName: "Sneaker" },
  { id: "power", title: "برق و گجت سفر", query: "portable power station", seedQueries: ["portable power station", "solar power bank"], iconName: "BatteryCharging" },
  { id: "water", title: "تفریحات آبی", query: "paddle board", seedQueries: ["paddle board", "kayak", "dry bag"], iconName: "Waves" },
];

export const ACTIVITY_DEPARTMENTS: Record<ActivitySlug, readonly string[]> = {
  camping: ["tents", "sleeping-bags", "lighting"],
  mountaineering: ["backpacks", "apparel", "lighting"],
  overland: ["furniture", "coolers", "kitchen", "power"],
  "kitchen-power": ["kitchen", "power", "lighting"],
  "water-sports": ["water"],
};
