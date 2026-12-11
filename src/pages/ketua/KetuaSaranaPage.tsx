import React, { useState, useEffect } from 'react';
import { assetService } from '../../services/assetService';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ConfirmDeleteModal } from '../../components/crud/ConfirmDeleteModal';
import { SarprasImportModal } from '../../components/crud/SarprasImportModal';
import { Modal } from '../../components/common/Modal';
import { useToast } from '../../hooks/useToast';
import { groupAssetsByLocation, normalizeAssetCategory } from '../../lib/assetGrouping';
import type { Asset } from '../../types';
import { Search, MapPin, Eye, Trash2, Box, CloudDownload } from 'lucide-react';

export const KetuaSaranaPage: React.FC = () => {
  const { success: toastSuccess, error: toastError } = useToast();

  const [assets, setAssets] = useState<Asset[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [loading, setLoading] = useState(true);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [assetToDelete, setAssetToDelete] = useState<Asset | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [selectedAssetDetail, setSelectedAssetDetail] = useState<Asset | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const [isSarprasModalOpen, setIsSarprasModalOpen] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState('');
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  useEffect(() => {
    loadAssets();
  }, []);

  const loadAssets = async () => {
    try {
      const data = await assetService.getAllAssets();
      setAssets(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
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

  const handleOpenDetail = (asset: Asset) => {
    setSelectedAssetDetail(asset);
    setIsDetailModalOpen(true);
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
          `Sebagian koleksi Firestore belum terhapus (${result.skippedCloudCollections.join(', ')}).`
        );
      }
    } catch (err: any) {
      console.error(err);
      toastError(err?.message || 'Gagal menghapus seluruh data sarana prasarana.');
    } finally {
      setIsDeletingAll(false);
    }
  };

  const categories = ['Semua', 'Bangku/Meja', 'Elektronik', 'Transportasi', 'Fasilitas Lainnya'];

  const filteredAssets = assets.filter(asset => {
    const matchesCategory =
      selectedCategory === 'Semua' ||
      normalizeAssetCategory(asset.category) === selectedCategory;
    const matchesSearch =
      asset.name.toLowerCase().includes(search.toLowerCase()) ||
      asset.code.toLowerCase().includes(search.toLowerCase()) ||
      asset.location.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  });
  const groupedAssets = groupAssetsByLocation(filteredAssets);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Data Sarana & Prasarana Kampus
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Monitoring seluruh inventaris fasilitas kampus dan pengelolaan data sarpras.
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
        </div>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Cari kode aset, nama fasilitas, atau lokasi ruangan..."
          className="w-full pl-10 pr-4 py-2.5 bg-white rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-purple-900"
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
                ? 'bg-purple-900 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Assets Grouped by Location and Category */}
      {groupedAssets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
          <Box size={36} className="mx-auto text-slate-300 mb-2" />
          <div className="font-bold text-slate-700">Tidak ada data sarana prasarana</div>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedAssets.map(location => (
            <section
              key={location.key}
              className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2">
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin size={17} className="mt-0.5 shrink-0 text-purple-900" />
                  <div className="min-w-0">
                    <h2 className="font-bold text-sm sm:text-base text-slate-900">{location.label}</h2>
                    {location.subtitle && (
                      <p className="text-xs text-slate-500">{location.subtitle}</p>
                    )}
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-900">
                  {location.categories.reduce((total, [, items]) => total + items.length, 0)} unit
                </span>
              </div>
              {location.categories.map(([category, categoryAssets]) => (
                <div key={`${location.key}-${category}`} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wide text-slate-700">
                      {category}
                    </h3>
                    <span className="text-xs text-slate-500">{categoryAssets.length} unit</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {categoryAssets.map(asset => (
                      <div
                        key={asset.id}
                        className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-col justify-between hover:border-purple-300 transition"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-xs font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded-md">
                              {asset.code}
                            </span>
                            <StatusBadge status={asset.status} size="sm" />
                          </div>
                          <h3 className="font-bold text-base text-slate-900">{asset.name}</h3>
                          <p className="text-xs text-slate-500 mt-1">{asset.location}</p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                          <button
                            onClick={() => handleOpenDetail(asset)}
                            className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                          >
                            <Eye size={14} />
                            <span>Detail</span>
                          </button>
                          <button
                            onClick={() => handleOpenDelete(asset)}
                            className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition"
                            title="Hapus aset jika diperlukan"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        message="Apakah Anda yakin ingin menghapus data ini?"
        itemName={assetToDelete?.name}
        isLoading={isDeleting}
      />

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
                className="w-full h-48 object-cover rounded-xl border border-slate-200"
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
                <span className="text-slate-500">Lokasi:</span>
                <span className="text-slate-800">{selectedAssetDetail.location}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Status Kondisi:</span>
                <StatusBadge status={selectedAssetDetail.status} size="sm" />
              </div>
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
            <p className="font-bold">
              Tindakan ini akan mengosongkan seluruh data berikut di perangkat ini & Firebase:
            </p>
            <ul className="list-disc pl-5 space-y-0.5">
              <li>
                Seluruh <strong>Sarana & Prasarana</strong> (termasuk hasil tarik API Sarpras, data
                bawaan, dan input manual)
              </li>
              <li>
                Seluruh <strong>Jadwal Pemeriksaan</strong> terkait aset
              </li>
              <li>
                Seluruh <strong>Hasil Inspeksi / Penginputan</strong> dan butir ceklisnya
              </li>
              <li>
                Seluruh <strong>Tindak Lanjut Perbaikan</strong> dan <strong>Laporan</strong>
              </li>
            </ul>
            <p className="pt-1 text-rose-800">
              Akun pengguna dan template ceklis tetap aman. Data di server utama Sarpras Mahardika
              tidak terpengaruh.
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
