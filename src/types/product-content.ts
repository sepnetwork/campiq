import type { PriceBasis } from "@/lib/pricing";

export type ContentBlock =
  | { kind: "heading" | "paragraph"; text: string }
  | { kind: "list"; items: string[]; ordered: boolean }
  | { kind: "table"; rows: { text: string; heading: boolean; colspan: number; rowspan: number; media?: { url: string; caption: string }[] }[][] }
  | { kind: "image"; url: string; caption: string }
  | { kind: "video"; url: string; poster?: string };

export interface ProductContent {
  version?: number;
  images: string[];
  hasSourceImages?: boolean;
  sourceTitle?: string;
  comfortTemperatureC?: number;
  thumbnails?: Record<string, string>;
  titleFa?: string;
  departmentId?: string;
  sourcePrice?: PriceBasis & { observedAt: number; validUntil?: number };
  extractionModel?: string;
  extractionSource?: "supplier" | "manufacturer";
  sourceUrl?: string;
  referenceUrl?: string;
  blocks: ContentBlock[];
  specs: { label: string; value: string }[];
  translated: boolean;
}

