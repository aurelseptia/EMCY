import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { sarprasService } from '../../services/sarprasService';
import { sarprasSyncService } from '../../services/sarprasSyncService';
import { useToast } from '../../hooks/useToast';
import type {
  SarprasLocation,
  SarprasLocationDetail,
  SarprasPingResponse,
} from '../../types/sarpras';

interface SarprasImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

export const SarprasImportModal: React.FC<SarprasImportModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const { success: toastSuccess, error: toastError } = useToast();

  const [pingInfo, setPingInfo] = useState<SarprasPingResponse | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [checkingConnection, setCheckingConnection] = useState(false);

  const [includeNonPublic, setIncludeNonPublic] = useState(false);
  const [locations, setLocations] = useState<SarprasLocation[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [searchRoom, setSearchRoom] = useState('');

  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
  const [locationDetail, setLocationDetail] = useState<SarprasLocationDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncAllStatus, setSyncAllStatus] = useState<string | null>(null);

  const checkAndLoad = async (nonPublic = includeNonPublic, forceRefresh = false) => {
    setCheckingConnection(true);
    setConnectionError(null);
    setLoadingLocations(true);
    try {
      const ping = await sarprasService.ping();
      setPingInfo(ping);
      const list = await sarprasService.getAllLocations({
        rooms_only: !nonPublic,
        forceRefresh,
      });
      setLocations(list);
    } catch (err: any) {
      setPingInfo(null);
      setLocations([]);
      setConnectionError(err?.message || 'Gagal terhubung ke API Sarpras.');
    } finally {
      setCheckingConnection(false);
      setLoadingLocations(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSelectedLocationId(null);
    setLocationDetail(null);
    setSearchRoom('');
    void checkAndLoad(includeNonPublic, false);
  }, [isOpen]);

  const handleToggleNonPublic = (checked: boolean) => {
    setIncludeNonPublic(checked);
    setSelectedLocationId(null);
    setLocationDetail(null);
    void checkAndLoad(checked, false);
  };

  const handleSelectLocation = async (loc: SarprasLocation) => {
    setSelectedLocationId(loc.id);
    setLocationDetail(null);
    setLoadingDetail(true);
    try {
      const detail = await sarprasService.getLocationDetail(loc.id);
      setLocationDetail(detail);
    } catch (err: any) {
      toastError(err?.message || 'Gagal memuat isi ruangan dari Sarpras.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleImportRoom = async () => {
    if (!locationDetail) return;
    if (locationDetail.stocks.length === 0) {
      toastError('Ruangan ini tidak memiliki stok aset tercatat di Sarpras.');
      return;
    }
    setSyncing(true);
    try {
      const result = await sarprasSyncService.syncLocationStocksToAssets(locationDetail);
      toastSuccess(
        `Berhasil menyinkronkan ${result.total} aset dari "${locationDetail.name}" (${result.imported} baru, ${result.updated} diperbarui).`
      );
      await onImported();
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyinkronkan aset ruangan ke EMCY.');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportAllRooms = async () => {
    setSyncingAll(true);
    setSyncAllStatus('Mengambil daftar lokasi dan seluruh stok dari API Sarpras...');
    try {
      const [allLocations, allStocks] = await Promise.all([
        sarprasService.getAllLocations({ rooms_only: false, forceRefresh: true }),
        sarprasService.getAllStocks(),
      ]);

      if (allStocks.length === 0) {
        toastError('Tidak ada data stok aset yang ditemukan di API Sarpras.');
        return;
      }

      setSyncAllStatus(`Menyimpan ${allStocks.length} aset ke EMCY...`);
      const result = await sarprasSyncService.syncAllStocksToAssets(
        allLocations,
        allStocks,
        (saved, total) => {
          setSyncAllStatus(`Menyimpan ${saved}/${total} aset ke EMCY...`);
        }
      );

      toastSuccess(
        `Berhasil menyinkronkan ${result.total} aset dari ${result.roomCount} ruangan (${result.imported} baru, ${result.updated} diperbarui).`
      );
      await onImported();
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyinkronkan seluruh ruangan dari API Sarpras.');
    } finally {
      setSyncingAll(false);
      setSyncAllStatus(null);
    }
  };

  const filteredLocations = useMemo(() => {
    const q = searchRoom.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      loc =>
        loc.name.toLowerCase().includes(q) || loc.full_name.toLowerCase().includes(q)
    );
  }, [locations, searchRoom]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tarik Data Ruangan dari API Sarpras"
      maxWidth="2xl"
    >
      <div className="space-y-4">
        {/* Status Koneksi */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50">
          <div className="flex items-start gap-2.5 min-w-0">
            {checkingConnection ? (
              <Loader2 size={18} className="mt-0.5 shrink-0 animate-spin text-amber-700" />
            ) : pingInfo ? (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
            )}
            <div className="text-xs min-w-0">
              {checkingConnection ? (
                <p className="font-semibold text-slate-700">Menguji koneksi ke API Sarpras...</p>
              ) : pingInfo ? (
                <>
                  <p className="font-bold text-emerald-800">
                    Terhubung ke Sarpras API ({pingInfo.api_version})
                  </p>
                  <p className="text-slate-500 truncate">
                    Kunci aktif: <span className="font-semibold text-slate-700">{pingInfo.key_name}</span>
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold text-rose-800">Koneksi API Sarpras Gagal</p>
                  <p className="text-rose-700">{connectionError}</p>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void checkAndLoad(includeNonPublic, true)}
            disabled={checkingConnection}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 shrink-0"
          >
            <RefreshCw size={14} className={checkingConnection ? 'animate-spin' : ''} />
            <span>Uji Ulang</span>
          </button>
        </div>

        {/* Pilihan Ruangan */}
        {pingInfo && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchRoom}
                  onChange={e => setSearchRoom(e.target.value)}
                  placeholder="Cari nama ruangan atau gedung..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeNonPublic}
                  onChange={e => handleToggleNonPublic(e.target.checked)}
                  className="rounded border-slate-300 text-amber-700 focus:ring-amber-500"
                />
                <span>Sertakan lokasi non-publik</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Daftar Ruangan */}
              <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-80">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                  Daftar Lokasi ({filteredLocations.length})
                </div>
                <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
                  {loadingLocations ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Memuat daftar lokasi...
                    </div>
                  ) : filteredLocations.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Tidak ada lokasi ditemukan.
                    </div>
                  ) : (
                    filteredLocations.map(loc => {
                      const active = selectedLocationId === loc.id;
                      return (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => void handleSelectLocation(loc)}
                          className={`w-full text-left px-3 py-2.5 transition ${
                            active
                              ? 'bg-amber-50 border-l-4 border-amber-700'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <MapPin
                              size={14}
                              className={`mt-0.5 shrink-0 ${
                                active ? 'text-amber-700' : 'text-slate-400'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {loc.name}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {loc.full_name}
                              </p>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Preview Isi Ruangan */}
              <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-80">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                  {locationDetail
                    ? `Inventaris: ${locationDetail.name} (${locationDetail.stocks.length})`
                    : 'Preview Inventaris Ruangan'}
                </div>
                <div className="overflow-y-auto flex-1 p-3">
                  {!selectedLocationId ? (
                    <p className="text-xs text-slate-500 text-center py-8">
                      Pilih salah satu ruangan di sebelah kiri untuk melihat daftar asetnya.
                    </p>
                  ) : loadingDetail ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                      <Loader2 size={16} className="animate-spin text-amber-700" />
                      <span>Mengambil data stok ruangan...</span>
                    </div>
                  ) : !locationDetail || locationDetail.stocks.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">
                      Belum ada stok aset tercatat pada lokasi ini.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {locationDetail.stocks.map(stock => (
                        <li
                          key={`${stock.location_id}-${stock.product_id}`}
                          className="p-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 truncate">
                              {stock.product?.name || `Barang #${stock.product_id}`}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold shrink-0">
                              {stock.qty} unit
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>Kode: {stock.product?.code || `SRP-${stock.product_id}`}</span>
                            {stock.product?.category && (
                              <span>Kategori: {stock.product.category}</span>
                            )}
                            <span>
                              B:{stock.condition_good} / KB:{stock.condition_not_good} / RB:
                              {stock.condition_bad}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <p className="text-[11px] text-slate-500">
                {syncAllStatus ||
                  'Data hanya dibaca dari Sarpras (read-only) dan disimpan sebagai snapshot di EMCY.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleImportAllRooms()}
                  disabled={syncing || syncingAll || loadingLocations}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold transition disabled:opacity-50 shrink-0"
                >
                  {syncingAll ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Layers size={14} />
                  )}
                  <span>{syncingAll ? 'Menyinkronkan Semua...' : 'Sinkronkan Semua Ruangan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleImportRoom()}
                  disabled={!locationDetail || locationDetail.stocks.length === 0 || syncing || syncingAll}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition disabled:opacity-50 shrink-0"
                >
                  {syncing ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <CloudDownload size={14} />
                  )}
                  <span>{syncing ? 'Menyinkronkan...' : 'Sinkronkan Ruangan Ini'}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
