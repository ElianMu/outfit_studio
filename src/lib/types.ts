export interface Item {
  id: string; user_id: string; status: string; processing_state: string; category: string; category_group: string;
  custom_tags: string[]; name: string; brand: string | null; series: string | null; model: string | null;
  color_main: string | null; color_secondary: string | null; color_name: string | null; size_label: string | null;
  style_tags: string[]; occasions: string[]; seasons: string[]; formality: number | null; metal: string | null;
  price_amount: number | null; price_currency: string | null; purchase_date: string | null; purchase_channel: string | null;
  wear_count: number; favorite_count: number; last_worn_on: string | null; duplicate_of: string | null; upload_id: string | null;
  created_at: string; updated_at: string;
}
export interface ItemImage { id: string; item_id: string; kind: string; storage_path: string; is_primary: boolean; width: number | null; height: number | null }
export interface Attr { id: string; item_id: string; attr_group: string; attr_key: string; value: string | null; source: string; confidence: number | null; note: string | null }
export interface Outfit {
  id: string; name: string; style_tags: string[]; slots: Record<string, string>; scores: Record<string, number>; total_score: number | null;
  analysis: { why?: string[]; strengths?: string[]; risks?: string[]; styling?: string[]; swaps?: { slot: string; item_ids: string[]; note: string }[]; summary?: string };
  context: Record<string, unknown>; source: string; is_favorite: boolean; created_at: string; batch_id: string | null;
}
export interface Weather {
  city: string; date: string; tempMax: number; tempMin: number; feelsMax: number; feelsMin: number; precipProb: number; precipMm: number;
  windMax: number; code: number; condition: string; season: string; now?: number;
}
