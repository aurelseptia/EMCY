import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { assetService } from '../../services/assetService';
import { reportService } from '../../services/reportService';
import {
  userAdminService,
  getEffectiveVerificationStatus,
} from '../../services/userAdminService';
import { StatusBadge } from '../../components/common/StatusBadge';
import type { Asset, Report } from '../../types';
import {
  FileText,
  ArrowRight,
  UserCheck,
} from 'lucide-react';

export const KetuaDashboardPage: React.FC = () => {
  const navigate = useNavigate();

  const [assets, setAssets] = useState<Asset[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [pendingUserCount, setPendingUserCount] = useState(0);

  useEffect(() => {
    loadData();
    const unsub = userAdminService.subscribeUsers(list => {
      setPendingUserCount(
        list.filter(u => getEffectiveVerificationStatus(u) === 'pending').length
      );
    });
    return () => unsub();
  }, []);

  const loadData = async () => {
    try {
      const [allAssets, allReports] = await Promise.all([
        assetService.getAllAssets(),
        reportService.getAllReports(),
      ]);

      setAssets(allAssets);
      setReports(allReports);
    } catch (err) {
      console.error(err);
    }
  };

  const goodCount = assets.filter(a => a.status === 'good').length;
  const needsRepairCount = assets.filter(a => a.status === 'needs_repair').length;
  const brokenCount = assets.filter(a => a.status === 'broken').length;
  const totalAssets = assets.length || 1;
  const healthPercent = Math.round((goodCount / totalAssets) * 100);

  const pendingReports = reports.filter(r => r.reportStatus === 'submitted');
  const latestReport = reports[0];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-purple-900 to-slate-900 rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-800/80 text-purple-200 text-xs font-semibold mb-3">
            <span>Ketua Sarana & Prasarana</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            Pemantauan & Evaluasi Sarpras
          </h1>
        </div>
      </div>

      {/* Main KPI Status Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Tingkat Kelayakan Fasilitas Kampus
            </span>
            <div className="text-3xl font-black text-slate-900 mt-1 flex items-baseline gap-2">
              <span>{healthPercent}%</span>
              <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                {goodCount} dari {totalAssets} Sarana Prima
              </span>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              onClick={() => navigate('/ketua/verifikasi')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                pendingUserCount > 0
                  ? 'bg-amber-50 text-amber-900 hover:bg-amber-100 border-amber-300'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200'
              }`}
            >
              <UserCheck size={15} />
              <span>Verifikasi Akun ({pendingUserCount})</span>
            </button>
            <button
              onClick={() => navigate('/ketua/laporan')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 text-purple-900 hover:bg-purple-100 text-xs font-bold border border-purple-200 transition"
            >
              <FileText size={15} />
              <span>Laporan ({pendingReports.length})</span>
            </button>
          </div>
        </div>

        {/* Multi-segment Progress Bar */}
        <div className="space-y-1.5">
          <div className="w-full bg-slate-100 rounded-full h-3 flex overflow-hidden">
            <div
              className="bg-emerald-500 h-full transition-all duration-300"
              style={{ width: `${(goodCount / totalAssets) * 100}%` }}
              title={`Baik: ${goodCount}`}
            />
            <div
              className="bg-amber-400 h-full transition-all duration-300"
              style={{ width: `${(needsRepairCount / totalAssets) * 100}%` }}
              title={`Perlu Perbaikan: ${needsRepairCount}`}
            />
            <div
              className="bg-rose-500 h-full transition-all duration-300"
              style={{ width: `${(brokenCount / totalAssets) * 100}%` }}
              title={`Rusak: ${brokenCount}`}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Baik: {goodCount}
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              Perlu Perbaikan: {needsRepairCount}
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              Rusak: {brokenCount}
            </span>
          </div>
        </div>
      </div>

      {/* Grid of Key Categories */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Mebel */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Mebel & Perabot</div>
          <div className="text-lg font-bold text-slate-900 mt-1">Bangku, Meja, Lemari</div>
          <div className="mt-2 text-xs text-slate-600">
            Total:{' '}
            <strong>{assets.filter(a => a.category === 'Mebel').length} Unit</strong>
          </div>
        </div>

        {/* Elektronik */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Peralatan Elektronik</div>
          <div className="text-lg font-bold text-slate-900 mt-1">Proyektor, Komputer, AC</div>
          <div className="mt-2 text-xs text-slate-600">
            Total:{' '}
            <strong>{assets.filter(a => a.category === 'Elektronik').length} Unit</strong>
          </div>
        </div>

        {/* Transportasi */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Armada Transportasi</div>
          <div className="text-lg font-bold text-slate-900 mt-1">Mobil & Kendaraan Kampus</div>
          <div className="mt-2 text-xs text-slate-600">
            Total:{' '}
            <strong>{assets.filter(a => a.category === 'Transportasi').length} Unit</strong>
          </div>
        </div>
      </div>

      {/* Quick Monitoring Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => navigate('/ketua/sarana')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs cursor-pointer hover:border-purple-400 hover:shadow-md transition flex flex-col justify-between"
        >
          <div>
            <h3 className="font-bold text-sm text-slate-900">Inventaris Sarana</h3>
            <p className="text-xs text-slate-500 mt-1">
              Lihat seluruh data fasilitas dan hapus jika diperlukan.
            </p>
          </div>
          <span className="text-xs font-bold text-purple-700 mt-3 flex items-center gap-1">
            Buka <ArrowRight size={13} />
          </span>
        </div>

        <div
          onClick={() => navigate('/ketua/jadwal')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs cursor-pointer hover:border-purple-400 hover:shadow-md transition flex flex-col justify-between"
        >
          <div>
            <h3 className="font-bold text-sm text-slate-900">Jadwal Pemeriksaan</h3>
            <p className="text-xs text-slate-500 mt-1">
              Pantau agenda jatuh tempo inspeksi dan hapus jika perlu.
            </p>
          </div>
          <span className="text-xs font-bold text-purple-700 mt-3 flex items-center gap-1">
            Buka <ArrowRight size={13} />
          </span>
        </div>

        <div
          onClick={() => navigate('/ketua/riwayat')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs cursor-pointer hover:border-purple-400 hover:shadow-md transition flex flex-col justify-between"
        >
          <div>
            <h3 className="font-bold text-sm text-slate-900">Arsip Ceklis OB</h3>
            <p className="text-xs text-slate-500 mt-1">
              Lihat hasil ceklis dan hapus arsip jika diperlukan.
            </p>
          </div>
          <span className="text-xs font-bold text-purple-700 mt-3 flex items-center gap-1">
            Buka <ArrowRight size={13} />
          </span>
        </div>

        <div
          onClick={() => navigate('/ketua/laporan')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs cursor-pointer hover:border-purple-400 hover:shadow-md transition flex flex-col justify-between"
        >
          <div>
            <h3 className="font-bold text-sm text-slate-900">Laporan Evaluasi Kepala Sarpras</h3>
            {latestReport ? (
              <>
                <p className="text-xs font-semibold text-slate-700 mt-2 line-clamp-1">
                  {latestReport.title}
                </p>
                <div className="flex items-center gap-2 mt-1.5">
                  <StatusBadge status={latestReport.reportStatus} size="sm" />
                  <span className="text-[11px] text-slate-500">Periode {latestReport.period}</span>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500 mt-1">
                Belum ada laporan evaluasi dari PJ Sarpras.
              </p>
            )}
          </div>
          <span className="text-xs font-bold text-purple-700 mt-3 flex items-center gap-1">
            Buka laporan <ArrowRight size={13} />
          </span>
        </div>
      </div>
    </div>
  );
};
