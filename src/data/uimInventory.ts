import type { Asset } from '../types';

type InventoryRow = [number, string, string, string, string, number];

const inventoryRows: InventoryRow[] = [
  [2, '040301', 'Lemari Besi/Metal', '1C', '(B01)', 1],
  [4, '040303', 'Rak Besi/Metal', '1F', '(B01)', 1],
  [7, '040306', 'Filling Kayu', '1A', '(B01)', 1],
  [7, '040306', 'Filling Kayu', '1F', '(B02)', 1],
  [8, '040308', 'Lemari Kaca', '1F', '(B01)', 1],
  [9, '040405', 'Lemari Kaca', '1B', '(B03)', 1],
  [9, '040405', 'Lemari Kaca', '1D', '(B05)', 1],
  [9, '040405', 'Lemari Kaca', '1E', '(B04)', 1],
  [9, '040405', 'Lemari Kaca', '1F', '(B01-B02)', 2],
  [11, '040412', 'Infocus', '1C', '(B04)', 1],
  [11, '040412', 'Infocus', '1F', '(B01-B03)', 3],
  [12, '040501', 'Meja Kerja', '1A', '(B10-B11)', 2],
  [12, '040501', 'Meja Kerja', '1B', '(B09)', 1],
  [12, '040501', 'Meja Kerja', '1C', '(B13-B15)', 3],
  [12, '040501', 'Meja Kerja', '1D', '(B16)', 1],
  [12, '040501', 'Meja Kerja', '1E', '(B12)', 1],
  [12, '040501', 'Meja Kerja', '1F', '(B01-B08)', 8],
  [13, '040505', 'Meja Komputer', '1F', '(B01)', 1],
  [14, '040509', 'Kursi Rapat', '1B', '(B09-B13)', 5],
  [14, '040509', 'Kursi Rapat', '1C', '(B20)', 1],
  [14, '040509', 'Kursi Rapat', '1D', '(B21)', 1],
  [14, '040509', 'Kursi Rapat', '1E', '(B15-B19)', 5],
  [14, '040509', 'Kursi Rapat', '1F', '(B01-B08)', 8],
  [14, '040509', 'Kursi Rapat', 'LOBY', '(B14)', 1],
  [15, '040510', 'Kursi Kerja', '1A', '(B04-B17)', 14],
  [15, '040510', 'Kursi Kerja', '1F', '(B01-B03)', 3],
  [16, '040511', 'Kursi Kuliah', '1B', '(B01-B45)', 45],
  [16, '040511', 'Kursi Kuliah', '1C', '(B108)', 1],
  [16, '040511', 'Kursi Kuliah', '1D', '(B109-B165)', 57],
  [16, '040511', 'Kursi Kuliah', '1E', '(B46-B107)', 62],
  [17, '040512', 'Kursi Tunggu', 'LOBY', '(B01)', 1],
  [18, '040513', 'Seperangkat Meja dan Kursi', '1F', '(B01)', 1],
  [18, '040513', 'Seperangkat Meja dan Kursi', 'LOBY', '(B02-B04)', 3],
  [19, '040514', 'Lain-Lain Mebeuler (Kursi dan Meja)', '1A', '(B01)', 1],
  [19, '040514', 'Lain-Lain Mebeuler (Kursi dan Meja)', '1E', '(B02)', 1],
  [20, '040603', 'Jam Elektronik', '1B', '(B02)', 1],
  [20, '040603', 'Jam Elektronik', '1D', '(B04)', 1],
  [20, '040603', 'Jam Elektronik', '1E', '(B03)', 1],
  [20, '040603', 'Jam Elektronik', '1F', '(B01)', 1],
  [22, '040803', 'AC', '1A', '(B02)', 1],
  [22, '040803', 'AC', '1B', '(B03)', 1],
  [22, '040803', 'AC', '1D', '(B06-B07)', 2],
  [22, '040803', 'AC', '1E', '(B04-B05)', 2],
  [22, '040803', 'AC', '1F', '(B01)', 1],
  [26, '041003', 'Televisi', 'LOBY', '(B01)', 1],
  [28, '041021', 'Kaca Cermin', '1F', '(B01)', 1],
  [29, '041022', 'Dispenser', '1F', '(B01)', 1],
  [31, '041026', 'Alat Pemadam Kebakaran', 'LOBY', '(B01)', 1],
  [32, '050201', 'PC Unit', '1F', '(B01-B02)', 2],
  [35, '050403', 'Printer', '1F', '(B01)', 1],
];

const roomNames: Record<string, string> = {
  '1A': 'Ruang Ketua dan Rapat',
  '1B': 'Ruang Kuliah',
  '1C': 'Ruang Konsultasi',
  '1D': 'Ruang Kuliah',
  '1E': 'Ruang Kuliah',
  '1F': 'Ruang Dosen Fak. Ekonomi',
  LOBY: 'Ruang Loby Depan',
};

function getCategory(name: string): string {
  const normalizedName = name.toLowerCase();
  if (
    ['lemari', 'rak ', 'filling', 'sekat', 'meja', 'kursi', 'mebeuler'].some(word =>
      normalizedName.includes(word)
    )
  ) {
    return 'Bangku/Meja';
  }
  if (
    normalizedName === 'ac' ||
    ['infocus', 'elektronik', 'ac ', 'televisi', 'dispenser', 'pc unit', 'printer'].some(word =>
      normalizedName.includes(word)
    )
  ) {
    return 'Elektronik';
  }
  return 'Fasilitas Lainnya';
}

export function createUimInventoryAssets(): Asset[] {
  const createdAt = new Date().toISOString();

  return inventoryRows.flatMap(([number, code, name, area, room, quantity]) => {
    const roomId = room.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const areaId = area.toLowerCase();

    return Array.from({ length: quantity }, (_, index) => {
      const unitNumber = index + 1;
      const unitLabel = String(unitNumber).padStart(3, '0');

      return {
        id: `uim-k2-${number}-${areaId}-${roomId}-${unitLabel}`,
        code: `${code}-${area}-${unitLabel}`,
        name,
        category: getCategory(name),
        location: `Kampus 2 / ${area} - ${roomNames[area]} / ${room}`,
        status: 'unchecked' as const,
        notes: `Kode barang sumber: ${code}. Unit ${unitNumber} dari ${quantity}. Kondisi tidak dicantumkan dalam file sumber.`,
        createdAt,
      };
    });
  });
}
