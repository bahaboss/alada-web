import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';
import { StatusPill } from '../ui/StatusPill';

interface FullStatsResponse {
  summary: {
    citizens: number;
    wards: number;
    doctors: number;
    dispatchers: number;
    totalPharmacies: number;
    pharmacies24x7: number;
    totalHospitals: number;
    totalMedicineItems: number;
    brigades: number;
    emergencies: number;
    activeEmergencies: number;
    knowledgeDocs: number;
    knowledgeChunks: number;
    newsPosts: number;
    aiAgentActive: boolean;
    aiHasApiKey: boolean;
    aiProvider: string;
  };
  ordersByStatus: {
    pending: number;
    confirmed: number;
    delivering: number;
    completed: number;
    cancelled: number;
    total: number;
  };
  byRegion: Array<{
    region: string;
    labelTk: string;
    pharmaciesCount: number;
    pharmacies24x7Count: number;
  }>;
}

export function AdminFullStatsTab() {
  const [data, setData] = useState<FullStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    apiClient
      .get<FullStatsResponse>('/alada-core-admin/cms/stats')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Statistika ýüklenmedi'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return <p className="text-xs text-slate-400">Doly statistika jemlenýär...</p>;
  }
  if (error) {
    return <p className="rounded-xl bg-rose-500/20 px-4 py-2 text-xs text-rose-200">{error}</p>;
  }
  if (!data) return null;

  const { summary, ordersByStatus, byRegion } = data;
  const maxPharmacies = Math.max(1, ...byRegion.map((r) => r.pharmaciesCount));

  const kpis = [
    { label: 'Jemi Dermanhanalar', value: summary.totalPharmacies, sub: `${summary.pharmacies24x7} sany 24/7` },
    { label: 'Derman Görnüşleri (Stok)', value: summary.totalMedicineItems, sub: 'Ähli dermanhanalar boýunça' },
    { label: 'Onlaýn Zakazlar', value: ordersByStatus.total, sub: `${ordersByStatus.pending} garaşýar · ${ordersByStatus.completed} ýetirildi` },
    { label: 'Raýatlar we Hossarlar', value: summary.citizens + summary.wards, sub: `${summary.citizens} raýat · ${summary.wards} hossar` },
    { label: 'Gyssagly SOS Çagyryşlar', value: summary.emergencies, sub: `${summary.activeEmergencies} häzir işjeň` },
    { label: 'Hassahanalar & Brigadalar', value: summary.totalHospitals + summary.brigades, sub: `${summary.totalHospitals} hassahana · ${summary.brigades} brigada` },
    { label: 'AI Bilim Resminamalary', value: summary.knowledgeDocs, sub: `${summary.knowledgeChunks} indeks bölegi` },
    { label: 'Saýt Täzelikleri', value: summary.newsPosts, sub: 'CMS çap edilen' },
  ];

  return (
    <div className="space-y-5">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-white/5 p-4">
        <div>
          <h2 className="font-display text-sm font-extrabold text-white">
            Doly Platforma we AI Dermanhana Statistikasy
          </h2>
          <p className="text-xs text-slate-400">
            AI Agent: {summary.aiProvider} · {summary.aiHasApiKey ? 'Şifrlendirilen API açary işjeň' : 'Lokal kliniki baza işjeň'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone={summary.aiAgentActive ? 'vital' : 'amber'}>
            {summary.aiAgentActive ? 'AI Agent Açyk' : 'AI Agent Ýapyk'}
          </StatusPill>
          <button
            type="button"
            onClick={load}
            className="rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/15"
          >
            Täzele
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-white/10 bg-white/5 p-4"
          >
            <p className="text-[11px] font-semibold text-slate-400">{item.label}</p>
            <p className="tabular-vitals mt-1.5 font-display text-2xl font-extrabold text-white">
              {item.value}
            </p>
            <p className="mt-1 text-[11px] text-sky-300">{item.sub}</p>
          </div>
        ))}
      </div>

      {/* Orders Breakdown + Regional Pharmacies */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <h3 className="font-display text-xs font-bold tracking-wide text-slate-300 uppercase">
            Onlaýn Dermanhana Zakazlary (Status boýunça)
          </h3>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: 'Garaşýar', value: ordersByStatus.pending, color: 'text-amber-300' },
              { label: 'Tassyklandy', value: ordersByStatus.confirmed, color: 'text-sky-300' },
              { label: 'Ýolda', value: ordersByStatus.delivering, color: 'text-indigo-300' },
              { label: 'Ýetirildi', value: ordersByStatus.completed, color: 'text-emerald-300' },
              { label: 'Ýatyryldy', value: ordersByStatus.cancelled, color: 'text-rose-300' },
              { label: 'Jemi', value: ordersByStatus.total, color: 'text-white' },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/10 bg-black/25 p-3">
                <p className="text-[11px] text-slate-400">{s.label}</p>
                <p className={`tabular-vitals mt-1 text-xl font-extrabold ${s.color}`}>
                  {s.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <h3 className="font-display text-xs font-bold tracking-wide text-slate-300 uppercase">
            Welaýatlar boýunça Dermanhanalar Torunyň Jemlemesi
          </h3>
          <div className="mt-4 space-y-2.5">
            {byRegion.map((r) => (
              <div key={r.region} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">{r.labelTk}</span>
                  <span className="tabular-vitals text-slate-400">
                    {r.pharmaciesCount} ({r.pharmacies24x7Count} sany 24/7)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                    style={{ width: `${Math.max(6, (r.pharmaciesCount / maxPharmacies) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
