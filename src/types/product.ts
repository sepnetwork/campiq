export type UaeStoreId =
  | "adventurehq"
  | "decathlon"
  | "amazon"
  | "noon"
  | "ace"
  | "dragonmart"
  | "sssports"
  | "sharafdg"
  | "carrefour";

export type StorePriority = "very-high" | "high" | "medium";
export type WeightClass = "light" | "medium" | "heavy";
export type DeliveryTier = "fast-air" | "standard-cargo";
export type ActivitySlug =
  | "camping"
  | "mountaineering"
  | "overland"
  | "kitchen-power"
  | "water-sports";

export interface UaeStoreConfig {
  id: UaeStoreId;
  name: string;
  domain: string;
  roleFa: string;
  priority: StorePriority;
  priorityLabelFa: string;
  rank: number;
  directConnector: "shopify" | "web-search";
  baseUrl: string;
}

export interface ActivityGateway {
  slug: ActivitySlug;
  indexLabel: string;
  title: string;
  subtitle: string;
  searchQuery: string;
  englishLabel: string;
}

export interface DepartmentInfo {
  id: string;
  title: string;
  query: string;
  seedQueries: string[];
  iconName:
    | "Tent"
    | "MoonStars"
    | "Backpack"
    | "Armchair"
    | "Flame"
    | "Snowflake"
    | "Flashlight"
    | "Sneaker"
    | "BatteryCharging"
    | "Waves";
}

export type SourceCurrency = "AED" | "USD" | "GBP" | "EUR";

interface ProductOffer {
  id: string;
  handle: string;
  title: string;
  titleFa?: string;
  brand: string;
  storeId: UaeStoreId | "uae-market" | "international-market";
  storeName: string;
  storeRole: string;
  storePriority: StorePriority;
  categoryLabel: string;
  departmentId?: string;
  image: string;
  hasSourceImages?: boolean;
  comfortTemperatureC?: number;
  description: string;
  sourceUrl: string | null;
  offerExpiresAt?: number;
  sourcePriceAmount: number;
  sourcePriceCurrency?: SourceCurrency;
  priceToman: number;
  manualPrice?: boolean;
  available: boolean;
  deliveryLabel: string;
  weightClass: WeightClass;
  specsHighlights: string[];
}

export type LiveProduct = ProductOffer & (
  | { deliveryTier: DeliveryTier; minWeeks: number; maxWeeks: number; shippingMethod: string }
  | { deliveryTier: null; minWeeks: null; maxWeeks: null; shippingMethod: null }
);

export interface AiSearchResponse {
  query: string;
  interpretedIntentFa: string;
  advisorTipsFa: string[];
  recommendedCategory: string;
  activeStoreIds: UaeStoreId[];
  products: LiveProduct[];
  totalCount: number;
  searchUnavailable?: boolean;
  incompleteResults?: boolean;
  unmatchedComfortTemperatureC?: number;
}

export interface CartItem {
  productId: string;
  title: string;
  image: string;
  storeName: string;
  brand: string;
  sourcePriceAmount: number;
  sourcePriceCurrency?: SourceCurrency;
  priceToman: number;
  minWeeks: number;
  maxWeeks: number;
  quantity: number;
}
