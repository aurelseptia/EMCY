import React, { useState, useEffect } from 'react';
import { assetService, SKIP_UIM_AUTO_IMPORT_KEY } from '../../services/assetService';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AssetModal } from '../../components/crud/AssetModal';
import { ConfirmDeleteModal } from '../../components/crud/ConfirmDeleteModal';
import { SarprasImportModal } from '../../components/crud/SarprasImportModal';
import { Modal } from '../../components/common/Modal';
import { useToast } from '../../hooks/useToast';
import { createUimInventoryAssets } from '../../data/uimInventory';
import { isFirebaseConfigured } from '../../services/firebase';
import { groupAssetsByLocation, normalizeAssetCategory } from '../../lib/assetGrouping';
import type { Asset } from '../../types';
import {
  Plus,
  Search,
  MapPin,
  Edit2,
  Trash2,
  Eye,
  Box,
  RotateCcw,
  CloudDownload,
} from 'lucide-react';

export const PJSaranaPage: React.FC = () => {
  const { success: toastSuccess, error: toastError } = useToast();

  const [assets, setAssets] = useState<Asset[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [loading, setLoading] = useState(true);

  // Modal State
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [assetToEdit, setAssetToEdit] = useState<Asset | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [assetToDelete, setAssetToDelete] = useState<Asset | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isSarprasModalOpen, setIsSarprasModalOpen] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState('');
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  const [selectedAssetDetail, setSelectedAssetDetail] = useState<Asset | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  useEffect(() => {
    loadAssets();
  }, []);

  const loadAssets = async () => {
    try {
      const skipAutoImport =
        typeof localStorage !== 'undefined' &&
        localStorage.getItem(SKIP_UIM_AUTO_IMPORT_KEY) === '1';

      if (!skipAutoImport) {
        const inventory = createUimInventoryAssets();
        if (isFirebaseConfigured()) {
          const result = await assetService.ensureUimInventoryInFirebase(inventory);
          if (result.imported > 0 || result.migrated > 0) {
            toastSuccess(
              `${inventory.length} unit inventaris disiapkan; ${result.imported} unit baru disimpan ke Firebase.`
            );
          }
        } else {
          await assetService.ensureUimInventoryInFirebase(inventory);
        }
      }

      const data = await assetService.getAllAssets();
      setAssets(data);
    } catch (err: any) {
      console.error(err);
      toastError(err?.message || 'Gagal memuat data sarana prasarana.');
      setAssets(await assetService.getLocalAssets());
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAdd = () => {
    setAssetToEdit(null);
    setIsAssetModalOpen(true);
  };

  const handleOpenEdit = (asset: Asset) => {
    setAssetToEdit(asset);
    setIsAssetModalOpen(true);
  };

  const handleOpenDelete = (asset: Asset) => {
    setAssetToDelete(asset);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!assetToDelete) return;
    setIsDeleting(true);
    try {
      await assetService.deleteAsset(assetToDelete.id);
      toastSuccess(`Sarana prasarana "${assetToDelete.name}" berhasil dihapus.`);
      setIsDeleteModalOpen(false);
      setAssetToDelete(null);
      await loadAssets();
    } catch (err: any) {
      toastError(err?.message || 'Gagal menghapus sarana prasarana.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRestoreInitialInventory = async () => {
    setIsRestoring(true);
    try {
      const inventory = createUimInventoryAssets();
      const result = await assetService.restoreUimInventory(inventory);
      setAssets(await assetService.getAllAssets());
      setIsRestoreModalOpen(false);
      toastSuccess(
        `${result.restored} unit inventaris dikembalikan ke data awal; ${result.added} unit yang hilang ditambahkan. Aset tambahan tetap dipertahankan.`
      );
    } catch (err: any) {
      console.error(err);
      toastError(err?.message || 'Gagal memulihkan data sarana prasarana.');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDeleteAllData = async () => {
    if (deleteAllConfirmText.trim().toUpperCase() !== 'HAPUS') {
      toastError('Ketik "HAPUS" untuk mengonfirmasi penghapusan seluruh data.');
      return;
    }
    setIsDeletingAll(true);
    try {
      const result = await assetService.deleteAllAssetsAndRelatedData();
      setAssets([]);
      setIsDeleteAllModalOpen(false);
      setDeleteAllConfirmText('');
      const { assets: a, schedules: s, inspections: i, followUps: f, reports: r } =
        result.deletedLocal;
      toastSuccess(
        `Seluruh data dibersihkan: ${a} aset, ${s} jadwal, ${i} inspeksi, ${f} tindak lanjut, ${r} laporan (${result.deletedCloudDocs} dokumen cloud).`
      );
      if (result.skippedCloudCollections.length > 0) {
        toastError(
          `Sebagian koleksi Firestore belum terhapus (${result.skippedCloudCollections.join(', ')}). Pastikan firestore.rules terbaru sudah di-deploy atau jalankan sebagai Ketua Sarpras.`
        );
      }
    } catch (err: any) {
      console.error(err);
      toastError(err?.message || 'Gagal menghapus seluruh data sarana prasarana.');
    } finally {
      setIsDeletingAll(false);
    }
  };

  const handleOpenDetail = (asset: Asset) => {
    setSelectedAssetDetail(asset);
    setIsDetailModalOpen(true);
  };

  const categories = ['Semua', 'Bangku/Meja', 'Elektronik', 'Transportasi', 'Fasilitas Lainnya'];

  const filteredAssets = assets.filter(asset => {
    const matchesCategory =
      selectedCategory === 'Semua' || normalizeAssetCategory(asset.category) === selectedCategory;
    const matchesSearch =
      asset.name.toLowerCase().includes(search.toLowerCase()) ||
      asset.code.toLowerCase().includes(search.toLowerCase()) ||
      asset.location.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const groupedAssets = groupAssetsByLocation(filteredAssets);

  return (
    <div className="space-y-4">
      {/* Header & Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Kelola Sarana & Prasarana
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Tambah, perbarui, dan pantau seluruh fasilitas kampus secara terpusat.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsSarprasModalOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-blue-50 text-blue-800 border border-blue-300 text-xs sm:text-sm font-bold transition active:scale-95"
          >
            <CloudDownload size={16} />
            <span>Tarik Data Sarpras</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDeleteAllConfirmText('');
              setIsDeleteAllModalOpen(true);
            }}
            disabled={isDeletingAll}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs sm:text-sm font-bold transition active:scale-95 disabled:opacity-50"
          >
            <Trash2 size={16} />
            <span>Hapus Semua Data</span>
          </button>
          <button
            type="button"
            onClick={() => setIsRestoreModalOpen(true)}
            disabled={!isFirebaseConfigured() || isRestoring}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 text-xs sm:text-sm font-bold transition active:scale-95 disabled:opacity-50"
          >
            <RotateCcw size={16} />
            <span>Pulihkan Data Awal</span>
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs sm:text-sm font-bold shadow-md transition active:scale-95"
          >
            <Plus size={16} />
            <span>Tambah Sarana Prasarana</span>
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Inventaris 259 unit akan disinkronkan otomatis ke Firebase. Kondisi setiap unit belum
        diperiksa; foto tidak disertakan.
      </p>

      {/* Search Input */}
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Cari kode aset, nama fasilitas, atau lokasi ruangan..."
          className="w-full pl-10 pr-4 py-2.5 bg-white rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
        />
      </div>

      {/* Category Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar text-xs font-semibold">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-xl whitespace-nowrap transition ${
              selectedCategory === cat
                ? 'bg-amber-700 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Menampilkan {filteredAssets.length} dari {assets.length} unit sarana prasarana dalam{' '}
        {groupedAssets.length} ruangan.
      </p>

      {groupedAssets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
          <Box size={36} className="mx-auto text-slate-300 mb-2" />
          <div className="font-bold text-slate-700">Tidak ada sarana prasarana ditemukan</div>
          <p className="text-xs text-slate-400">Tekan tombol 'Tambah Sarana Prasarana' untuk membuat data baru.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedAssets.map(room => {
            const roomAssetCount = room.categories.reduce(
              (total, [, categoryAssets]) => total + categoryAssets.length,
              0
            );
            return (
              <section key={room.key} className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin size={17} className="mt-0.5 shrink-0 text-amber-700" />
                    <div className="min-w-0">
                      <h2 className="font-bold text-sm sm:text-base text-slate-900">{room.label}</h2>
                      {room.subtitle && (
                        <p className="text-xs text-slate-500">{room.subtitle}</p>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    {roomAssetCount} unit
                  </span>
                </div>

                {room.categories.map(([category, categoryAssets]) => (
                  <div key={`${room.key}-${category}`} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wide text-slate-700">
                        {category}
                      </h3>
                      <span className="text-xs text-slate-500">{categoryAssets.length} unit</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {categoryAssets.map(asset => {
                        const assetLocationParts = asset.location
                          .split('/')
                          .map(part => part.trim())
                          .filter(Boolean);
                        const roomDetail =
                          assetLocationParts.length > 2
                            ? assetLocationParts.slice(2).join(' / ')
                            : '';

                        return (
                          <div
                            key={asset.id}
                            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-col justify-between hover:border-amber-400 transition"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="text-xs font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded-md">
                                  {asset.code}
                                </span>
                                <StatusBadge status={asset.status} size="sm" />
                              </div>
                              <h4 className="font-bold text-base text-slate-900">{asset.name}</h4>
                              {roomDetail && (
                                <p className="text-xs text-slate-500 mt-1">Area: {roomDetail}</p>
                              )}
                              {asset.notes && (
                                <p className="text-xs text-slate-600 mt-2 line-clamp-1 italic">
                                  "{asset.notes}"
                                </p>
                              )}
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                              <button
                                onClick={() => handleOpenDetail(asset)}
                                className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                              >
                                <Eye size={14} />
                                <span>Detail</span>
                              </button>

                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => handleOpenEdit(asset)}
                                  className="p-1.5 rounded-lg text-slate-600 hover:text-amber-800 hover:bg-amber-50 transition"
                                  title="Edit sarana prasarana"
                                >
                                  <Edit2 size={15} />
                                </button>
                                <button
                                  onClick={() => handleOpenDelete(asset)}
                                  className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition"
                                  title="Hapus sarana prasarana"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <AssetModal
        isOpen={isAssetModalOpen}
        onClose={() => setIsAssetModalOpen(false)}
        assetToEdit={assetToEdit}
        onSuccess={loadAssets}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        message="Apakah Anda yakin ingin menghapus data ini?"
        itemName={assetToDelete?.name}
        isLoading={isDeleting}
      />

      <Modal
        isOpen={isRestoreModalOpen}
        onClose={() => {
          if (!isRestoring) setIsRestoreModalOpen(false);
        }}
        title="Pulihkan Data Sarana Prasarana"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-bold">
              Inventaris UIM akan dikembalikan ke nilai awal dari data sumber.
            </p>
            <p className="mt-2 text-xs">
              Status pemeriksaan, catatan, foto, dan perubahan pada unit inventaris tersebut akan
              direset. Aset tambahan di luar inventaris UIM tidak akan dihapus.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsRestoreModalOpen(false)}
              disabled={isRestoring}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleRestoreInitialInventory}
              disabled={isRestoring}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold disabled:opacity-50"
            >
              <RotateCcw size={14} />
              {isRestoring ? 'Memulihkan...' : 'Ya, Pulihkan Data'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="Detail Sarana Prasarana"
        maxWidth="md"
      >
        {selectedAssetDetail && (
          <div className="space-y-4">
            {selectedAssetDetail.photoUrl && (
              <img
                src={selectedAssetDetail.photoUrl}
                alt={selectedAssetDetail.name}
                className="w-full h-48 object-cover rounded-xl border border-slate-200 shadow-xs"
              />
            )}

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Kode Aset:</span>
                <span className="font-bold text-slate-900">{selectedAssetDetail.code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nama Fasilitas:</span>
                <span className="font-bold text-slate-900">{selectedAssetDetail.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Kategori:</span>
                <span className="text-slate-800 font-medium">{selectedAssetDetail.category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Lokasi Penempatan:</span>
                <span className="text-slate-800">{selectedAssetDetail.location}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Kondisi Terkini:</span>
                <StatusBadge status={selectedAssetDetail.status} size="sm" />
              </div>
              {selectedAssetDetail.notes && (
                <div className="pt-2 border-t border-slate-200 text-xs text-slate-600">
                  <strong>Catatan:</strong> {selectedAssetDetail.notes}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setIsDetailModalOpen(false);
                  handleOpenEdit(selectedAssetDetail);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition"
              >
                <Edit2 size={14} />
                <span>Edit Sarana Ini</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      <SarprasImportModal
        isOpen={isSarprasModalOpen}
        onClose={() => setIsSarprasModalOpen(false)}
        onImported={async () => {
          setAssets(await assetService.getAllAssets());
        }}
      />

      <Modal
        isOpen={isDeleteAllModalOpen}
        onClose={() => {
          if (!isDeletingAll) {
            setIsDeleteAllModalOpen(false);
            setDeleteAllConfirmText('');
          }
        }}
        title="Hapus Seluruh Data Sarana & Penginputan"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1.5">
            <p className="font-bold">Tindakan ini akan mengosongkan seluruh data berikut di perangkat ini & Firebase:</p>
            <ul className="list-disc pl-5 space-y-0.5">
              <li>Seluruh <strong>Sarana & Prasarana</strong> (termasuk hasil tarik API Sarpras, data bawaan, dan input manual)</li>
              <li>Seluruh <strong>Jadwal Pemeriksaan</strong> terkait aset</li>
              <li>Seluruh <strong>Hasil Inspeksi / Penginputan</strong> dan butir ceklisnya</li>
              <li>Seluruh <strong>Tindak Lanjut Perbaikan</strong> dan <strong>Laporan</strong></li>
            </ul>
            <p className="pt-1 text-rose-800">
              Akun pengguna dan template ceklis tetap aman. Data di server utama Sarpras Mahardika tidak terpengaruh.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Ketik <span className="font-black text-rose-700">HAPUS</span> untuk konfirmasi:
            </label>
            <input
              type="text"
              value={deleteAllConfirmText}
              onChange={e => setDeleteAllConfirmText(e.target.value)}
              placeholder="Ketik HAPUS"
              disabled={isDeletingAll}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold tracking-wider uppercase text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setIsDeleteAllModalOpen(false);
                setDeleteAllConfirmText('');
              }}
              disabled={isDeletingAll}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteAllData()}
              disabled={isDeletingAll || deleteAllConfirmText.trim().toUpperCase() !== 'HAPUS'}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50"
            >
              {isDeletingAll ? 'Menghapus...' : 'Ya, Hapus Semua Data'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
