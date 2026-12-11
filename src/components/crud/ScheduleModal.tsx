import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../common/Modal';
import { useToast } from '../../hooks/useToast';
import { assetService } from '../../services/assetService';
import { formatTanggalIndonesia } from '../../lib/date';
import { normalizeAssetCategory } from '../../lib/assetGrouping';
import { matchBestTemplateForAsset } from '../../lib/defaultChecklistTemplates';
import type {
  InspectionSchedule,
  Asset,
  ChecklistTemplate,
  ChecklistItem,
  User,
  ScheduleStatus,
  FrequencyType,
} from '../../types';
import { Calendar, Save, Loader2, Search, MapPin, Check, X, ListChecks } from 'lucide-react';

interface ScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  scheduleToEdit?: InspectionSchedule | null;
  onSuccess: () => void;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  onClose,
  scheduleToEdit,
  onSuccess,
}) => {
  const { success: toastSuccess, error: toastError } = useToast();

  const [assets, setAssets] = useState<Asset[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [obUsers, setObUsers] = useState<User[]>([]);

  const [assetId, setAssetId] = useState('');
  const [assetSearch, setAssetSearch] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [templatePreviewItems, setTemplatePreviewItems] = useState<ChecklistItem[]>([]);
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [frequency, setFrequency] = useState<FrequencyType>('daily');
  const [status, setStatus] = useState<ScheduleStatus>('pending');
  const [isLoading, setIsLoading] = useState(false);

  const pickBestTemplateId = (
    targetAsset: Asset | undefined,
    allTemplates: ChecklistTemplate[]
  ): string => {
    if (!targetAsset) return '';
    return matchBestTemplateForAsset(targetAsset.category, targetAsset.name, allTemplates)?.id || '';
  };

  useEffect(() => {
    if (!isOpen) return;
    setAssetSearch('');
    setSelectedLocation('');
    void loadOptions();
  }, [isOpen, scheduleToEdit]);

  useEffect(() => {
    if (!templateId) {
      setTemplatePreviewItems([]);
      return;
    }
    let cancelled = false;
    void assetService.getItemsByTemplateId(templateId).then(items => {
      if (!cancelled) {
        setTemplatePreviewItems(items);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [templateId, templates]);

  const loadOptions = async () => {
    try {
      await assetService.ensureDefaultChecklistTemplates();
      const [allAssets, allTemplates, allObs] = await Promise.all([
        assetService.getAllAssets(),
        assetService.getAllTemplates(),
        assetService.getOBUsers(),
      ]);
      const sortedAssets = [...allAssets].sort((a, b) => {
        const locCmp = (a.location || '').localeCompare(b.location || '', 'id');
        if (locCmp !== 0) return locCmp;
        return (a.name || '').localeCompare(b.name || '', 'id');
      });
      setAssets(sortedAssets);
      setTemplates(allTemplates);
      setObUsers(allObs);

      if (scheduleToEdit) {
        setAssetId(scheduleToEdit.assetId);
        const scheduledAsset = sortedAssets.find(asset => asset.id === scheduleToEdit.assetId);
        const matchingTemplates = allTemplates.filter(
          template =>
            scheduledAsset &&
            normalizeAssetCategory(template.assetCategory) ===
              normalizeAssetCategory(scheduledAsset.category)
        );
        setTemplateId(
          matchingTemplates.some(template => template.id === scheduleToEdit.templateId)
            ? scheduleToEdit.templateId
            : pickBestTemplateId(scheduledAsset, allTemplates)
        );
        setAssignedTo(scheduleToEdit.assignedTo || '');
        setDueDate(scheduleToEdit.dueDate);
        setFrequency(scheduleToEdit.frequency);
        setStatus(scheduleToEdit.status);
      } else {
        const defaultAsset = sortedAssets[0];
        setAssetId(defaultAsset?.id || '');
        setTemplateId(pickBestTemplateId(defaultAsset, allTemplates));
        setAssignedTo(allObs[0]?.uid || '');
        setDueDate(new Date().toISOString().split('T')[0]);
        setFrequency('daily');
        setStatus('pending');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const uniqueLocations = useMemo(() => {
    const locs = new Set<string>();
    assets.forEach(a => {
      if (a.location?.trim()) locs.add(a.location.trim());
    });
    return Array.from(locs).sort((a, b) => a.localeCompare(b, 'id'));
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return assets.filter(a => {
      if (selectedLocation && a.location.trim() !== selectedLocation) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [assets, assetSearch, selectedLocation]);

  const visibleAssets = filteredAssets.slice(0, 60);

  const handleSelectAsset = (nextAsset: Asset) => {
    setAssetId(nextAsset.id);
    setTemplateId(pickBestTemplateId(nextAsset, templates));
  };

  const selectedAsset = assets.find(asset => asset.id === assetId);
  const matchingTemplates = useMemo(() => {
    if (!selectedAsset) return templates;
    const best = matchBestTemplateForAsset(selectedAsset.category, selectedAsset.name, templates);
    const cat = normalizeAssetCategory(selectedAsset.category);
    const ordered: ChecklistTemplate[] = [];
    const seen = new Set<string>();
    if (best) {
      ordered.push(best);
      seen.add(best.id);
    }
    for (const t of templates) {
      if (!seen.has(t.id) && normalizeAssetCategory(t.assetCategory) === cat) {
        ordered.push(t);
        seen.add(t.id);
      }
    }
    for (const t of templates) {
      if (!seen.has(t.id)) {
        ordered.push(t);
        seen.add(t.id);
      }
    }
    return ordered;
  }, [selectedAsset, templates]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!assetId) {
      toastError('Silakan pilih sarana prasarana.');
      return;
    }
    if (!templateId) {
      toastError('Silakan pilih template ceklis.');
      return;
    }
    if (!matchingTemplates.some(template => template.id === templateId)) {
      toastError('Pilih template ceklis yang valid.');
      return;
    }
    if (!dueDate) {
      toastError('Tanggal jatuh tempo wajib diisi.');
      return;
    }

    const assignedUser = obUsers.find(u => u.uid === assignedTo);

    setIsLoading(true);
    try {
      if (scheduleToEdit) {
        await assetService.updateSchedule(scheduleToEdit.id, {
          assetId,
          templateId,
          assignedTo: assignedTo || undefined,
          assignedToName: assignedUser?.name,
          dueDate,
          frequency,
          status,
        });
        toastSuccess('Jadwal pemeriksaan berhasil diperbarui.');
      } else {
        await assetService.createSchedule({
          assetId,
          templateId,
          assignedTo: assignedTo || undefined,
          assignedToName: assignedUser?.name,
          dueDate,
          frequency,
          status,
        });
        toastSuccess('Jadwal pemeriksaan baru berhasil dibuat.');
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyimpan jadwal pemeriksaan.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={scheduleToEdit ? 'Edit Jadwal Pemeriksaan' : 'Buat Jadwal Pemeriksaan Baru'}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Pilih Sarana Prasarana (Single-Select dengan Filter Ruangan & Pencarian) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-700">
              Pilih 1 Sarana Prasarana <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] text-slate-500">
              {filteredAssets.length} dari {assets.length} item
            </span>
          </div>

          {/* Filter Ruangan & Pencarian */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={selectedLocation}
              onChange={e => setSelectedLocation(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-900"
            >
              <option value="">Semua Ruangan ({uniqueLocations.length})</option>
              {uniqueLocations.map(loc => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={assetSearch}
                onChange={e => setAssetSearch(e.target.value)}
                placeholder="Cari nama barang atau kode..."
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-900"
              />
              {assetSearch && (
                <button
                  type="button"
                  onClick={() => setAssetSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Hapus pencarian"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Item Terpilih */}
          {selectedAsset && (
            <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-blue-950 truncate">
                  Terpilih: [{selectedAsset.code}] {selectedAsset.name}
                </div>
                <div className="text-[11px] text-blue-800 truncate flex items-center gap-1">
                  <MapPin size={11} className="shrink-0" />
                  <span className="truncate">{selectedAsset.location}</span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-blue-900 text-white text-[10px] font-bold shrink-0">
                1 Item
              </span>
            </div>
          )}

          {/* Daftar Pilihan Single-Select */}
          <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
            {visibleAssets.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                Tidak ada sarana prasarana yang cocok dengan filter.
              </div>
            ) : (
              visibleAssets.map(a => {
                const isSelected = a.id === assetId;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => handleSelectAsset(a)}
                    className={`w-full text-left px-3 py-2 transition flex items-center justify-between gap-2 ${
                      isSelected ? 'bg-blue-50/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-blue-900 bg-blue-100/70 px-1.5 py-0.5 rounded">
                          {a.code}
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">{a.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {a.location} · {a.category}
                      </div>
                    </div>
                    {isSelected && <Check size={16} className="text-blue-900 shrink-0" />}
                  </button>
                );
              })
            )}
            {filteredAssets.length > visibleAssets.length && (
              <div className="px-3 py-1.5 bg-slate-50 text-[11px] text-slate-500 text-center">
                Menampilkan {visibleAssets.length} dari {filteredAssets.length} item — gunakan filter
                ruangan atau pencarian untuk mempersempit.
              </div>
            )}
          </div>
        </div>

        {/* Pilih Template Ceklis */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Template Ceklis <span className="text-rose-500">*</span>
          </label>
          <select
            required
            value={templateId}
            onChange={e => setTemplateId(e.target.value)}
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-900 bg-white"
          >
            {matchingTemplates.length === 0 && (
              <option value="">Tidak ada template untuk kategori sarana ini</option>
            )}
            {matchingTemplates.map(t => (
              <option key={t.id} value={t.id}>
                {t.name} — {t.assetCategory} ({t.frequency})
              </option>
            ))}
          </select>

          {/* Preview Butir Ceklis untuk Petugas Lapangan */}
          {templatePreviewItems.length > 0 && (
            <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                <ListChecks size={13} className="text-blue-900 shrink-0" />
                <span>Butir Ceklis yang Akan Diperiksa Petugas ({templatePreviewItems.length}):</span>
              </div>
              <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600">
                {templatePreviewItems.map(item => (
                  <li key={item.id}>{item.question}</li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Petugas OB yang Ditugaskan */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tugaskan Kepada Petugas OB
          </label>
          <select
            value={assignedTo}
            onChange={e => setAssignedTo(e.target.value)}
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-900 bg-white"
          >
            <option value="">Semua Petugas OB (Bebas diambil)</option>
            {obUsers.map(u => (
              <option key={u.uid} value={u.uid}>
                {u.name} ({u.email})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Tanggal Jatuh Tempo */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Jatuh Tempo <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={e => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-900 bg-white"
            />
            {dueDate && (
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                Terpilih: <span className="text-slate-700 font-semibold">{formatTanggalIndonesia(dueDate)}</span>
              </p>
            )}
          </div>

          {/* Frekuensi */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Frekuensi
            </label>
            <select
              value={frequency}
              onChange={e => setFrequency(e.target.value as FrequencyType)}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-900 bg-white"
            >
              <option value="daily">Harian</option>
              <option value="weekly">Mingguan</option>
              <option value="monthly">Bulanan</option>
            </select>
          </div>
        </div>

        {/* Status Jadwal */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Status Jadwal
          </label>
          <select
            value={status}
            onChange={e => setStatus(e.target.value as ScheduleStatus)}
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-900 bg-white"
          >
            <option value="pending">Menunggu (Pending)</option>
            <option value="in_progress">Sedang Berjalan (In Progress)</option>
            <option value="completed">Selesai (Completed)</option>
            <option value="late">Terlambat (Late)</option>
          </select>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-100 transition disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold shadow-md transition disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Save size={16} />
                <span>Simpan Jadwal</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
