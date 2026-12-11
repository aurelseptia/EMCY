export interface SarprasPaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface SarprasPaginatedResponse<T> {
  data: T[];
  meta: SarprasPaginationMeta;
}

export interface SarprasDataResponse<T> {
  data: T;
}

export interface SarprasPingResponse {
  status: string;
  api_version: string;
  key_name: string;
  server_time: string;
}

export interface SarprasUnit {
  id: number;
  name: string;
  description: string | null;
}

export interface SarprasCategory {
  id: number;
  name: string;
  unit_id: number | null;
  products_count?: number;
}

export interface SarprasLocation {
  id: number;
  name: string;
  full_name: string;
  parent_id: number | null;
  is_room: boolean;
  unit_id: number | null;
  length_m: number | null;
  width_m: number | null;
}

export interface SarprasProductSummary {
  id: number;
  code: string;
  name: string;
  category: string | null;
}

export interface SarprasLocationSummary {
  id: number;
  name: string;
}

export interface SarprasStock {
  id: number;
  product_id: number;
  location_id: number;
  qty: number;
  condition_good: number;
  condition_not_good: number;
  condition_bad: number;
  year: number | null;
  source: string | null;
  prodi_tags: string[];
  updated_at: string;
  product?: SarprasProductSummary;
  location?: SarprasLocationSummary;
}

export interface SarprasLocationDetail extends SarprasLocation {
  stocks: SarprasStock[];
}

export type SarprasProductType = 'asset' | 'consumable';

export interface SarprasProduct {
  id: number;
  code: string;
  name: string;
  type: SarprasProductType;
  category: { id: number; name: string } | null;
  brand: string | null;
  material: string | null;
  owner: string | null;
  unit_id: number | null;
  satuan: string | null;
  total_qty: number;
}

export interface SarprasProductDetail extends SarprasProduct {
  stocks: SarprasStock[];
}
