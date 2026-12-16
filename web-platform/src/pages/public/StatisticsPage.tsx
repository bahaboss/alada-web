import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AmbulanceBeaconIcon,
  EcgTelemetryIcon,
  HospitalBuildingIcon,
} from '../../components/icons/AladaIcons';
import { LiveStatsSection } from '../../components/landing/LiveStatsSection';
import type { RegionNetworkNode } from '../../components/landing/RegionsNetworkSection';
import { BentoCard } from '../../components/ui/BentoCard';
import { MedicalDisclaimerBanner } from '../../components/ui/MedicalDisclaimerBanner';
import { apiClient } from '../../lib/api-client';

export function StatisticsPage() {
  const [regions, setRegions] = useState<RegionNetworkNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(false);
    apiClient
      .get<{ regions: RegionNetworkNode[] }>('/public/regions-network')
      .then((res) => setRegions(res.regions))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const chartData = regions.map((r) => ({
    name: r.labelTk.replace(' welaýaty', '').replace(' şäheri', ''),
    keselhana: r.hospitals.length,
    dermanhana: r.pharmacies24x7.length,
    brigada: r.brigades.total,
  }));

  return (
    <div className="pt-16 pb-16">
      <div className="mx-auto max-w-3xl px-4 pt-8 text-center sm:px-6">
        <p className="font-display text-xs font-bold tracking-[0.2em] text-rose-400 uppercase">
          Jemgyýetçilik Analitikasy · 7 Sebit
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-5xl">
          ALADA Janly Sanly Statistika
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base">
          5 welaýat, Aşgabat we Arkadag boýunça lukmançylyk edaralarynyň, 24/7 dermanhanalaryň we
          işjeň tiz kömek brigadalarynyň deňeşdirme görkezijileri.
        </p>
      </div>

      {/* Live KPI Cards Section */}
      <LiveStatsSection />

      {/* Regional Coverage Bar Chart */}
      <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
        <BentoCard
          padding="lg"
          eyebrow="Sebitleýin Örtük"
          title="7 sebit boýunça keselhana, 24/7 dermanhana we brigada sany"
          icon={<HospitalBuildingIcon size={22} tone="medical" />}
        >
          {loading ? (
            <div role="status" className="py-12 text-center text-xs text-ink-secondary">
              Grafik maglumatlary ýüklenýär...
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 py-10 text-center text-xs text-ink-primary"
            >
              <span>Sebit analitikasyny ýükläp bolmady.</span>
              <button
                type="button"
                onClick={loadData}
                className="rounded-full bg-gradient-medical px-4 py-1.5 font-bold text-white"
              >
                Gaýtadan synan
              </button>
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="keselhana" name="Keselhana" fill="#0284c7" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="dermanhana"
                    name="24/7 Dermanhana"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar dataKey="brigada" name="Tiz Kömek Brigada" fill="#e11d48" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </BentoCard>

        {/* Regional Brigade Specialization Breakdown */}
        {!loading && !error && regions.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {regions.map((r) => (
              <BentoCard
                key={r.region}
                padding="sm"
                title={r.labelTk}
                icon={<AmbulanceBeaconIcon size={18} tone="emergency" />}
              >
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-canvas p-2">
                    <p className="tabular-vitals text-base font-extrabold text-ink-primary">
                      {r.brigades.available}
                    </p>
                    <p className="text-[10px] text-ink-muted">Elýeterli</p>
                  </div>
                  <div className="rounded-xl bg-canvas p-2">
                    <p className="tabular-vitals text-base font-extrabold text-amber-400">
                      {r.brigades.busy}
                    </p>
                    <p className="text-[10px] text-ink-muted">Meşgul</p>
                  </div>
                  <div className="rounded-xl bg-canvas p-2">
                    <p className="tabular-vitals text-base font-extrabold text-sky-400">
                      {r.hospitals.length + r.pharmacies24x7.length}
                    </p>
                    <p className="text-[10px] text-ink-muted">Edara</p>
                  </div>
                </div>
              </BentoCard>
            ))}
          </div>
        ) : null}

        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <EcgTelemetryIcon size={16} tone="vital" />
          <span>Ähli sanlar `/api/public/stats` we `/api/public/regions-network` maglumat bazasyndan gönüden-göni alynýar.</span>
        </div>

        <MedicalDisclaimerBanner />
      </div>
    </div>
  );
}
