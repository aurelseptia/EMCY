import type { Asset } from '../types';

const categoryOrder = [
  'Bangku/Meja',
  'Elektronik',
  'Transportasi',
  'Fasilitas Lainnya',
];

export function normalizeAssetCategory(category: string | null | undefined): string {
  const normalized = typeof category === 'string' ? category.trim().toLowerCase() : '';

  if (
    ['bangku/meja', 'mebel', 'meubel', 'furniture', 'perabot'].includes(normalized) ||
    ['bangku', 'meja', 'kursi'].some(name => normalized.includes(name))
  ) {
    return 'Bangku/Meja';
  }
  if (normalized === 'elektronik') return 'Elektronik';
  if (normalized === 'transportasi') return 'Transportasi';
  return 'Fasilitas Lainnya';
}

export function groupAssetsByLocation(assets: Asset[]) {
  const locations = new Map<
    string,
    {
      label: string;
      subtitle: string;
      categories: Map<string, Asset[]>;
    }
  >();

  for (const asset of assets) {
    const locationParts = asset.location
      .split('/')
      .map(part => part.trim())
      .filter(Boolean);
    const inventoryRoomMatch = locationParts[1]?.match(/^([0-9]+[A-Z]?|LOBY)\s*-\s*(.+)$/i);
    const locationKey = inventoryRoomMatch
      ? `${locationParts[0]} / ${inventoryRoomMatch[1].toUpperCase()}`
      : asset.location.trim() || 'Lokasi belum diatur';
    const location = locations.get(locationKey) || {
      label: inventoryRoomMatch
        ? `${inventoryRoomMatch[1].toUpperCase()} - ${inventoryRoomMatch[2]}`
        : asset.location.trim() || 'Lokasi belum diatur',
      subtitle: inventoryRoomMatch ? locationParts[0] : '',
      categories: new Map<string, Asset[]>(),
    };
    const category = normalizeAssetCategory(asset.category);
    const categoryAssets = location.categories.get(category) || [];
    categoryAssets.push(asset);
    location.categories.set(category, categoryAssets);
    locations.set(locationKey, location);
  }

  return Array.from(locations.entries())
    .map(([key, location]) => ({
      key,
      ...location,
      categories: Array.from(location.categories.entries()).sort(
        ([categoryA], [categoryB]) =>
          categoryOrder.indexOf(categoryA) - categoryOrder.indexOf(categoryB)
      ),
    }))
    .sort((locationA, locationB) =>
      locationA.label.localeCompare(locationB.label, 'id', { numeric: true })
    );
}
