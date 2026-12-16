import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  BLOOD_TYPE_LABELS,
  BloodType,
  DonationStatus,
  REGION_LABELS,
  Region,
} from '@alada/shared';
import { BloodDropIcon, CheckVerifiedIcon } from '../icons/AladaIcons';
import { GlassModal } from '../ui/GlassModal';
import { StatusPill } from '../ui/StatusPill';
import { getMapTileLayerProps } from '../../lib/mapConfig';
import { REGION_CENTERS_WEB } from '../../lib/regions';

export interface BloodDonorRichItem {
  id: string;
  bloodType: BloodType;
  region: Region;
  isAvailableUrgent: boolean;
  status: DonationStatus;
  lastDonationDate: string | null;
  donorDisplayName: string;
  phone: string | null;
  gpsLat: number | null;
  gpsLng: number | null;
  selfiePhotoUrl: string | null;
  age: number | null;
  biometricVerified: boolean;
  allergies: string | null;
  chronicDiseases: string | null;
  healthCardStatus: string;
  lastBp: string;
}

interface Props {
  donors: BloodDonorRichItem[];
  selectedBlood: string;
  onSelectBlood: (bt: string) => void;
  selectedRegion?: string;
  onSelectRegion?: (reg: string) => void;
  darkSurface?: boolean;
  compact?: boolean;
}

function getDonorCoords(d: BloodDonorRichItem, index: number): [number, number] {
  if (typeof d.gpsLat === 'number' && typeof d.gpsLng === 'number') {
    return [d.gpsLat, d.gpsLng];
  }
  const base = REGION_CENTERS_WEB[d.region] ?? { lat: 37.9601, lng: 58.3261 };
  const angle = (index * 137.5 * Math.PI) / 180;
  const dist = 0.012 + (index % 5) * 0.008;
  return [base.lat + Math.sin(angle) * dist, base.lng + Math.cos(angle) * dist];
}

function MapInvalidateOnMount() {
  const map = useMap();
  useEffect(() => {
    const id = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(id);
  }, [map]);
  return null;
}

export function BloodDonorMapExplorer({
  donors,
  selectedBlood,
  onSelectBlood,
  selectedRegion,
  onSelectRegion,
  darkSurface = false,
  compact = false,
}: Props) {
  const [selectedDonor, setSelectedDonor] = useState<BloodDonorRichItem | null>(null);
  const [fullMapOpen, setFullMapOpen] = useState(false);

  const visibleDonors = useMemo(
    () =>
      donors.filter(
        (d) =>
          (!selectedBlood || d.bloodType === selectedBlood) &&
          (!selectedRegion || d.region === selectedRegion),
      ),
    [donors, selectedBlood, selectedRegion],
  );

  const mapCenter = useMemo<[number, number]>(() => {
    const regCenter = selectedRegion ? REGION_CENTERS_WEB[selectedRegion as Region] : undefined;
    if (regCenter) {
      return [regCenter.lat, regCenter.lng];
    }
    if (visibleDonors[0]) {
      return getDonorCoords(visibleDonors[0], 0);
    }
    return [37.9601, 58.3261];
  }, [selectedRegion, visibleDonors]);

  const makeBloodPin = (bt: BloodType) =>
    L.divIcon({
      className: 'bg-transparent border-0',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#e11d48;color:#fff;font-weight:800;font-size:11px;border:2px solid #fff;box-shadow:0 6px 16px rgba(225,29,72,0.55);">${BLOOD_TYPE_LABELS[bt]}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

  const surfaceCard = darkSurface
    ? 'border-white/10 bg-white/5 text-white'
    : 'border-slate-500/15 bg-canvas text-ink-primary';

  return (
    <div className="space-y-4">
      {/* Roman Numeral Blood Group Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSelectBlood('')}
            className={`min-h-9 rounded-full border px-3 py-1 text-xs font-extrabold transition ${
              !selectedBlood
                ? 'border-rose-500 bg-rose-600 text-white'
                : darkSurface
                  ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                  : 'border-slate-500/20 bg-surface text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Ähli ({donors.length})
          </button>
          {(Object.values(BloodType) as BloodType[]).map((bt) => {
            const active = selectedBlood === bt;
            const cnt = donors.filter((d) => d.bloodType === bt).length;
            return (
              <button
                key={bt}
                type="button"
                onClick={() => onSelectBlood(active ? '' : bt)}
                className={`tabular-vitals min-h-9 rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                  active
                    ? 'border-rose-500 bg-rose-600 text-white shadow-xs'
                    : darkSurface
                      ? 'border-white/15 bg-white/5 text-slate-200 hover:border-rose-400/50'
                      : 'border-slate-500/20 bg-surface text-ink-primary hover:border-alada-red/40'
                }`}
              >
                {BLOOD_TYPE_LABELS[bt]} <span className="opacity-70">({cnt})</span>
              </button>
            );
          })}
        </div>

        {onSelectRegion ? (
          <select
            value={selectedRegion ?? ''}
            onChange={(e) => onSelectRegion(e.target.value)}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold ${
              darkSurface
                ? 'border-white/15 bg-slate-900 text-white'
                : 'border-slate-500/20 bg-surface text-ink-primary'
            }`}
          >
            <option value="">Ähli sebitler</option>
            {(Object.values(Region) as Region[]).map((r) => (
              <option key={r} value={r}>
                {REGION_LABELS[r]}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* Interactive Donor Map + Direct Call Donor List */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div
          className={`relative overflow-hidden rounded-3xl border ${
            darkSurface ? 'border-white/15' : 'border-slate-500/15'
          } ${compact ? 'h-[260px] lg:col-span-6' : 'min-h-[340px] sm:min-h-[380px] lg:col-span-6 lg:h-full'}`}
        >
          <button
            type="button"
            onClick={() => setFullMapOpen(true)}
            className="absolute top-3 right-3 z-20 rounded-full border border-white/25 bg-[#071124]/88 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-md backdrop-blur-md transition hover:bg-sky-600"
          >
            Kartany doly aç
          </button>
          <MapContainer
            key={`${mapCenter[0]}-${mapCenter[1]}-${selectedBlood}`}
            center={mapCenter}
            zoom={selectedRegion ? 11 : 6}
            scrollWheelZoom={false}
            className="h-full w-full"
          >
            <MapInvalidateOnMount />
            <TileLayer {...getMapTileLayerProps()} />
            {visibleDonors.map((d, idx) => (
              <Marker
                key={d.id}
                position={getDonorCoords(d, idx)}
                icon={makeBloodPin(d.bloodType)}
              >
                <Popup>
                  <div className="space-y-1.5 text-xs text-slate-900">
                    <p className="font-extrabold">
                      {d.donorDisplayName} · {BLOOD_TYPE_LABELS[d.bloodType]}
                    </p>
                    <p className="text-[11px] text-slate-600">{REGION_LABELS[d.region]}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {d.phone ? (
                        <a
                          href={`tel:${d.phone}`}
                          className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Jaň et
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setSelectedDonor(d)}
                        className="rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Saglyk karty
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

        <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1 lg:col-span-6">
          {visibleDonors.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-muted">
              Saýlanan gan topary boýunça işjeň donor tapylmady.
            </p>
          ) : (
            visibleDonors.map((d) => (
              <div
                key={d.id}
                className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border p-3 text-xs transition ${surfaceCard}`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedDonor(d)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div className="relative flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-rose-500/50 bg-rose-500/15 font-display text-sm font-extrabold text-rose-500">
                    {d.selfiePhotoUrl ? (
                      <img
                        src={d.selfiePhotoUrl}
                        alt={d.donorDisplayName}
                        className="size-full rounded-full object-cover"
                      />
                    ) : (
                      <span>{BLOOD_TYPE_LABELS[d.bloodType]}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-display font-extrabold">{d.donorDisplayName}</p>
                      <span className="tabular-vitals shrink-0 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10.5px] font-extrabold text-rose-500">
                        {BLOOD_TYPE_LABELS[d.bloodType]}
                      </span>
                    </div>
                    <p
                      className={`truncate text-[11px] ${
                        darkSurface ? 'text-slate-300' : 'text-ink-secondary'
                      }`}
                    >
                      {REGION_LABELS[d.region]} · {d.healthCardStatus}
                    </p>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  {d.phone ? (
                    <a
                      href={`tel:${d.phone}`}
                      className="inline-flex min-h-9 items-center rounded-full bg-emerald-600 px-3.5 py-1.5 text-[11px] font-extrabold text-white transition hover:brightness-110"
                    >
                      Jaň et
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setSelectedDonor(d)}
                    className={`min-h-9 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                      darkSurface
                        ? 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                        : 'border-slate-500/20 bg-surface text-ink-primary hover:border-alada-blue'
                    }`}
                  >
                    Kart
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Full-Frame Blood Donor Map Modal (92vw x 85dvh, edge-to-edge) */}
      <GlassModal
        open={fullMapOpen}
        onClose={() => setFullMapOpen(false)}
        title="Gan Donorlarynyň Doly Kartasy"
        subtitle={
          selectedRegion
            ? `${REGION_LABELS[selectedRegion as Region]} · ${visibleDonors.length} işjeň donor`
            : `Ähli 7 sebit · ${visibleDonors.length} işjeň donor`
        }
        maxWidth="full"
        flushBody
      >
        <div className="h-full w-full overflow-hidden rounded-2xl border border-slate-500/15">
          <MapContainer
            key={`full-${mapCenter[0]}-${mapCenter[1]}-${selectedBlood}`}
            center={mapCenter}
            zoom={selectedRegion ? 12 : 7}
            scrollWheelZoom
            className="h-full w-full"
          >
            <MapInvalidateOnMount />
            <TileLayer {...getMapTileLayerProps()} />
            {visibleDonors.map((d, idx) => (
              <Marker
                key={`full-${d.id}`}
                position={getDonorCoords(d, idx)}
                icon={makeBloodPin(d.bloodType)}
              >
                <Popup>
                  <div className="space-y-1.5 text-xs text-slate-900">
                    <p className="font-extrabold">
                      {d.donorDisplayName} · {BLOOD_TYPE_LABELS[d.bloodType]}
                    </p>
                    <p className="text-[11px] text-slate-600">{REGION_LABELS[d.region]}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {d.phone ? (
                        <a
                          href={`tel:${d.phone}`}
                          className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Jaň et
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setFullMapOpen(false);
                          setSelectedDonor(d);
                        }}
                        className="rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Saglyk karty
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </GlassModal>

      {/* Donor Health Card Modal */}
      <GlassModal
        open={Boolean(selectedDonor)}
        onClose={() => setSelectedDonor(null)}
        title={selectedDonor ? `${selectedDonor.donorDisplayName}: Saglyk Karty` : 'Donor Saglyk Karty'}
        subtitle="Gyssagly gan donorçylygy üçin tassyklanan saglyk we aragatnaşyk maglumatlary"
        maxWidth="md"
      >
        {selectedDonor ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-4">
              <div className="relative flex size-16 shrink-0 items-center justify-center rounded-full border-2 border-alada-red/60 bg-alada-red-soft font-display text-xl font-extrabold text-alada-red-dark">
                {selectedDonor.selfiePhotoUrl ? (
                  <img
                    src={selectedDonor.selfiePhotoUrl}
                    alt={selectedDonor.donorDisplayName}
                    className="size-full rounded-full object-cover"
                  />
                ) : (
                  <span>{BLOOD_TYPE_LABELS[selectedDonor.bloodType]}</span>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-extrabold text-ink-primary">
                    {selectedDonor.donorDisplayName}
                  </h3>
                  <StatusPill tone="emergency" icon={<BloodDropIcon size={13} tone="emergency" />}>
                    Gan topary: {BLOOD_TYPE_LABELS[selectedDonor.bloodType]}
                  </StatusPill>
                </div>
                <p className="text-ink-secondary">
                  {REGION_LABELS[selectedDonor.region]}
                  {selectedDonor.age ? ` · ${selectedDonor.age} ýaş` : ''}
                  {selectedDonor.biometricVerified ? ' · ✓ Biometrik tassyklanan' : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-slate-500/15 bg-canvas p-3">
                <p className="text-[10.5px] font-bold text-ink-muted">Saglyk ýagdaýy</p>
                <p className="mt-1 font-bold text-alada-emerald-dark">
                  {selectedDonor.healthCardStatus}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-500/15 bg-canvas p-3">
                <p className="text-[10.5px] font-bold text-ink-muted">Soňky gan basyşy</p>
                <p className="tabular-vitals mt-1 font-extrabold text-ink-primary">
                  {selectedDonor.lastBp}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-500/15 bg-canvas p-3">
                <p className="text-[10.5px] font-bold text-ink-muted">Allergiýalar</p>
                <p className="mt-1 font-semibold text-ink-primary">
                  {selectedDonor.allergies || 'Bellik ýok'}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-500/15 bg-canvas p-3">
                <p className="text-[10.5px] font-bold text-ink-muted">Dowamly keseller</p>
                <p className="mt-1 font-semibold text-ink-primary">
                  {selectedDonor.chronicDiseases || 'Bellik ýok'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <StatusPill
                tone={selectedDonor.isAvailableUrgent ? 'vital' : 'medical'}
                icon={<CheckVerifiedIcon size={14} tone="vital" />}
              >
                {selectedDonor.isAvailableUrgent ? 'Gyssagly çagyryşa taýýar' : 'Meýilnamalaýyn'}
              </StatusPill>

              {selectedDonor.phone ? (
                <a
                  href={`tel:${selectedDonor.phone}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-600 px-5 py-2 font-display text-xs font-extrabold text-white shadow-sm transition hover:brightness-110"
                >
                  <span>Jaň et ({selectedDonor.phone})</span>
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </GlassModal>
    </div>
  );
}
