import type { ChecklistTemplate } from '../types';
import { normalizeAssetCategory } from './assetGrouping';

export interface DefaultChecklistQuestion {
  question: string;
  isRequired: boolean;
}

export interface DefaultChecklistTemplateDef {
  id: string;
  name: string;
  assetCategory: string;
  frequency: ChecklistTemplate['frequency'];
  deletedStorageKey: string;
  /** Regex nama barang yang otomatis cocok dengan template ini */
  assetNamePattern?: RegExp;
  /** Prioritas pencocokan nama (lebih tinggi dicek lebih dulu) */
  matchPriority: number;
  questions: DefaultChecklistQuestion[];
  matchesExisting: (t: ChecklistTemplate) => boolean;
}

export const DEFAULT_AC_TEMPLATE_ID = 'tpl-ac';
export const DEFAULT_KURSI_TEMPLATE_ID = 'tpl-kursi';
export const DEFAULT_MEJA_TEMPLATE_ID = 'tpl-meja';
export const DEFAULT_LEMARI_TEMPLATE_ID = 'tpl-lemari';
export const DEFAULT_PAPAN_TULIS_TEMPLATE_ID = 'tpl-papan-tulis';
export const DEFAULT_PROYEKTOR_TEMPLATE_ID = 'tpl-proyektor';
export const DEFAULT_KIPAS_TEMPLATE_ID = 'tpl-kipas';
export const DEFAULT_KOMPUTER_TEMPLATE_ID = 'tpl-komputer';
export const DEFAULT_DISPENSER_TEMPLATE_ID = 'tpl-dispenser';
export const DEFAULT_FURNITURE_TEMPLATE_ID = 'tpl-mebel';
export const DEFAULT_ELECTRONICS_TEMPLATE_ID = 'tpl-elektronik';
export const DEFAULT_GENERAL_TEMPLATE_ID = 'tpl-fasilitas';

export const DEFAULT_AC_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Unit AC menyala normal dan merespons remote control.', isRequired: true },
  { question: 'Hembusan angin terasa dingin dan merata sesuai pengaturan suhu.', isRequired: true },
  { question: 'Tidak ada kebocoran air (menetes) dari unit indoor maupun pipa pembuangan.', isRequired: true },
  { question: 'Filter udara dan kisi-kisi unit indoor bersih serta tidak berdebu tebal.', isRequired: true },
  { question: 'Tidak terdengar suara bising, getaran abnormal, atau bau tidak sedap.', isRequired: true },
  { question: 'Kabel daya, stop kontak, dan sakelar/MCB AC aman serta tidak panas.', isRequired: true },
  { question: 'Unit outdoor (kipas dan kompresor) beroperasi normal tanpa hambatan.', isRequired: true },
];

export const DEFAULT_KURSI_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Kaki & rangka kursi lurus dan kokoh (tidak bengkok, patah, berkarat parah, atau goyang).', isRequired: true },
  { question: 'Dudukan & sandaran utuh (tidak berlubang, retak, sobek, atau tajam).', isRequired: true },
  { question: 'Baut, mur, las, atau lipatan kursi lengkap dan tidak longgar/macet.', isRequired: true },
  { question: 'Permukaan bersih, bebas coretan, noda membandel, dan layak diduduki dengan nyaman.', isRequired: true },
];

export const DEFAULT_MEJA_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Kaki & rangka meja stabil dan kokoh (tidak bengkok, goyang, atau patah).', isRequired: true },
  { question: 'Daun meja rata dan utuh (tidak berlubang, mengelupas tajam, lapuk, atau retak).', isRequired: true },
  { question: 'Laci/rak bawah (jika ada) utuh, tidak macet, dan baut sambungan kencang.', isRequired: true },
  { question: 'Permukaan meja bersih, bebas coretan, dan layak dipakai untuk belajar/bekerja.', isRequired: true },
];

export const DEFAULT_LEMARI_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Bodi lemari/rak kokoh, berdiri tegak, dan tidak penyok parah atau berkarat/lapuk.', isRequired: true },
  { question: 'Pintu, engsel, rel, dan handle berfungsi lancar (tidak macet, miring, atau copot).', isRequired: true },
  { question: 'Kunci dan kaca pintu (jika ada) utuh, tidak retak/pecah, serta dapat dikunci baik.', isRequired: true },
  { question: 'Rak/ambalan bagian dalam kuat menopang barang, bersih, dan tidak melengkung.', isRequired: true },
];

export const DEFAULT_PAPAN_TULIS_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Permukaan papan rata dan mulus (tidak tergores dalam, berlubang, atau menggelembung).', isRequired: true },
  { question: 'Tinta spidol mudah dihapus bersih tanpa meninggalkan bekas hitam permanen.', isRequired: true },
  { question: 'Bingkai, dudukan/kaki, atau gantungan dinding terpasang kuat dan tidak miring/longgar.', isRequired: true },
  { question: 'Tempat spidol/penghapus utuh, tidak patah, dan aman digunakan.', isRequired: true },
];

export const DEFAULT_PROYEKTOR_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Proyektor menyala normal dan lampu tidak redup/berkedip/indikator warning menyala.', isRequired: true },
  { question: 'Tampilan gambar tajam, fokus jelas, warna normal, dan tidak ada bintik/garis rusak.', isRequired: true },
  { question: 'Kabel HDMI/VGA, kabel daya, dan port konektor utuh serta terhubung stabil.', isRequired: true },
  { question: 'Bracket gantung/dudukan kokoh, ventilasi bersih dari debu, dan tidak cepat panas.', isRequired: true },
];

export const DEFAULT_KIPAS_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Kipas menyala di semua tingkat kecepatan dan hembusan angin normal.', isRequired: true },
  { question: 'Baling-baling berputar stabil tanpa suara berisik, getaran keras, atau bau hangus.', isRequired: true },
  { question: 'Jaring pelindung dan dudukan/bracket utuh, kencang, serta bersih dari debu tebal.', isRequired: true },
  { question: 'Kabel daya, steker, dan sakelar/tarikan aman, tidak terkelupas, dan tidak longgar.', isRequired: true },
];

export const DEFAULT_KOMPUTER_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Perangkat (PC/Laptop/Printer) menyala normal tanpa error, hang, atau mati mendadak.', isRequired: true },
  { question: 'Layar/monitor tampil jernih tanpa garis, pecah, berkedip, atau dead pixel parah.', isRequired: true },
  { question: 'Keyboard, mouse, tombol, dan port USB/jaringan berfungsi semua tanpa macet.', isRequired: true },
  { question: 'Kabel daya/adaptor utuh, tidak panas berlebih, dan bodi fisik bersih serta layak pakai.', isRequired: true },
];

export const DEFAULT_DISPENSER_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Keran air panas/dingin/normal mengalir lancar dan tidak menetes/bocor.', isRequired: true },
  { question: 'Fungsi pemanas dan pendingin bekerja sesuai indikator tanpa bau hangus.', isRequired: true },
  { question: 'Bodi, dudukan galon, dan penampung tetesan utuh, bersih, serta tidak berlumut.', isRequired: true },
  { question: 'Kabel daya dan stop kontak aman, kering, serta tidak panas.', isRequired: true },
];

export const DEFAULT_FURNITURE_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Rangka dan kaki mebel kokoh, tidak bengkok, patah, atau goyang.', isRequired: true },
  { question: 'Permukaan dudukan, sandaran, atau daun meja utuh (tidak berlubang, retak, atau tajam).', isRequired: true },
  { question: 'Baut, mur, atau sambungan las terpasang lengkap dan tidak longgar.', isRequired: true },
  { question: 'Permukaan bersih, bebas coretan/noda membandel, dan layak digunakan.', isRequired: true },
];

export const DEFAULT_ELECTRONICS_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Perangkat menyala normal dan seluruh fungsi utama bekerja dengan baik.', isRequired: true },
  { question: 'Kabel daya, steker, dan stop kontak utuh, tidak terkelupas, dan tidak panas.', isRequired: true },
  { question: 'Bodi/casing perangkat utuh, tidak pecah, berlubang, atau berkarat parah.', isRequired: true },
  { question: 'Tidak ada suara bising, getaran abnormal, bau hangus, dan perangkat bersih layak pakai.', isRequired: true },
];

export const DEFAULT_GENERAL_CHECKLIST_QUESTIONS: DefaultChecklistQuestion[] = [
  { question: 'Fisik sarana/fasilitas utuh (tidak patah, berlubang, retak, atau rusak berat).', isRequired: true },
  { question: 'Fungsi utama (pintu, engsel, kunci, jendela, sofa, dll.) berjalan lancar.', isRequired: true },
  { question: 'Permukaan bersih, bebas coretan atau kotoran yang mengganggu.', isRequired: true },
  { question: 'Posisi stabil, aman, dan secara keseluruhan layak dipakai untuk kegiatan kampus.', isRequired: true },
];

export const DEFAULT_TEMPLATE_DEFINITIONS: DefaultChecklistTemplateDef[] = [
  {
    id: DEFAULT_AC_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan AC',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_ac',
    assetNamePattern: /\bac\b|air\s*conditioner/i,
    matchPriority: 100,
    questions: DEFAULT_AC_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_AC_TEMPLATE_ID || /\bac\b/i.test(t.name),
  },
  {
    id: DEFAULT_KURSI_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Kursi',
    assetCategory: 'Bangku/Meja',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_kursi',
    assetNamePattern: /\bkursi\b|\bbangku\b|\bchitose\b/i,
    matchPriority: 95,
    questions: DEFAULT_KURSI_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_KURSI_TEMPLATE_ID || /\bkursi\b/i.test(t.name),
  },
  {
    id: DEFAULT_MEJA_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Meja',
    assetCategory: 'Bangku/Meja',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_meja',
    assetNamePattern: /\bmeja\b|\bpodium\b|\bmimbar\b/i,
    matchPriority: 95,
    questions: DEFAULT_MEJA_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_MEJA_TEMPLATE_ID || /\bmeja\b/i.test(t.name),
  },
  {
    id: DEFAULT_LEMARI_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Lemari & Rak',
    assetCategory: 'Fasilitas Lainnya',
    frequency: 'monthly',
    deletedStorageKey: 'emcy_deleted_tpl_lemari',
    assetNamePattern: /\blemari\b|\brak\b|\bloker\b|\bfilling\b|\bcabinet\b/i,
    matchPriority: 95,
    questions: DEFAULT_LEMARI_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_LEMARI_TEMPLATE_ID || /\blemari\b|\brak\b/i.test(t.name),
  },
  {
    id: DEFAULT_PAPAN_TULIS_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Papan Tulis',
    assetCategory: 'Fasilitas Lainnya',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_papan_tulis',
    assetNamePattern: /papan\s*tulis|white\s*board|whiteboard|blackboard/i,
    matchPriority: 95,
    questions: DEFAULT_PAPAN_TULIS_CHECKLIST_QUESTIONS,
    matchesExisting: t =>
      t.id === DEFAULT_PAPAN_TULIS_TEMPLATE_ID || /papan\s*tulis|whiteboard/i.test(t.name),
  },
  {
    id: DEFAULT_PROYEKTOR_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Proyektor / LCD',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_proyektor',
    assetNamePattern: /proyektor|projector|infocus|\blcd\b/i,
    matchPriority: 95,
    questions: DEFAULT_PROYEKTOR_CHECKLIST_QUESTIONS,
    matchesExisting: t =>
      t.id === DEFAULT_PROYEKTOR_TEMPLATE_ID || /proyektor|projector/i.test(t.name),
  },
  {
    id: DEFAULT_KIPAS_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Kipas Angin',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_kipas',
    assetNamePattern: /kipas|exhaust\s*fan|\bfan\b/i,
    matchPriority: 90,
    questions: DEFAULT_KIPAS_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_KIPAS_TEMPLATE_ID || /kipas/i.test(t.name),
  },
  {
    id: DEFAULT_KOMPUTER_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Komputer & Perangkat IT',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_komputer',
    assetNamePattern: /komputer|\bpc\b|laptop|monitor|printer|scanner|\bcpu\b/i,
    matchPriority: 90,
    questions: DEFAULT_KOMPUTER_CHECKLIST_QUESTIONS,
    matchesExisting: t =>
      t.id === DEFAULT_KOMPUTER_TEMPLATE_ID || /komputer|laptop|printer/i.test(t.name),
  },
  {
    id: DEFAULT_DISPENSER_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Dispenser Air',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_dispenser',
    assetNamePattern: /dispenser/i,
    matchPriority: 90,
    questions: DEFAULT_DISPENSER_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_DISPENSER_TEMPLATE_ID || /dispenser/i.test(t.name),
  },
  {
    id: DEFAULT_FURNITURE_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Mebel Umum',
    assetCategory: 'Bangku/Meja',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_mebel',
    matchPriority: 20,
    questions: DEFAULT_FURNITURE_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_FURNITURE_TEMPLATE_ID,
  },
  {
    id: DEFAULT_ELECTRONICS_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Peralatan Elektronik',
    assetCategory: 'Elektronik',
    frequency: 'weekly',
    deletedStorageKey: 'emcy_deleted_tpl_elektronik',
    matchPriority: 20,
    questions: DEFAULT_ELECTRONICS_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_ELECTRONICS_TEMPLATE_ID,
  },
  {
    id: DEFAULT_GENERAL_TEMPLATE_ID,
    name: 'Ceklis Pemeriksaan Fasilitas Umum',
    assetCategory: 'Fasilitas Lainnya',
    frequency: 'monthly',
    deletedStorageKey: 'emcy_deleted_tpl_fasilitas',
    matchPriority: 10,
    questions: DEFAULT_GENERAL_CHECKLIST_QUESTIONS,
    matchesExisting: t => t.id === DEFAULT_GENERAL_TEMPLATE_ID,
  },
];

/**
 * Mencari template ceklis paling spesifik untuk sebuah barang berdasarkan nama barang,
 * lalu fallback ke template umum sesuai kategori aset.
 */
export function matchBestTemplateForAsset(
  category: string,
  assetName: string | undefined,
  templates: ChecklistTemplate[]
): ChecklistTemplate | undefined {
  if (templates.length === 0) return undefined;

  const trimmedName = (assetName || '').trim();
  if (trimmedName) {
    const specificDefs = [...DEFAULT_TEMPLATE_DEFINITIONS]
      .filter(def => def.assetNamePattern)
      .sort((a, b) => b.matchPriority - a.matchPriority);

    for (const def of specificDefs) {
      if (def.assetNamePattern!.test(trimmedName)) {
        const found = templates.find(def.matchesExisting);
        if (found) return found;
      }
    }
  }

  const normalizedCategory = normalizeAssetCategory(category);
  const categoryMatches = templates.filter(
    t => normalizeAssetCategory(t.assetCategory) === normalizedCategory
  );
  if (categoryMatches.length === 0) return undefined;

  // Prefer template umum kategori daripada template khusus barang lain (misal AC untuk proyektor)
  const genericIds = new Set([
    DEFAULT_FURNITURE_TEMPLATE_ID,
    DEFAULT_ELECTRONICS_TEMPLATE_ID,
    DEFAULT_GENERAL_TEMPLATE_ID,
  ]);
  const genericMatch = categoryMatches.find(t => genericIds.has(t.id));
  if (genericMatch) return genericMatch;

  return categoryMatches[0];
}
