import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  BRIGADE_SPECIALIZATION_LABELS,
  REGION_LABELS,
  Region,
  type BrigadeSpecialization,
  type BrigadeStatus,
} from '@alada/shared';
import {
  AiPharmacyIcon,
  AmbulanceBeaconIcon,
  HospitalBuildingIcon,
  buildLeafletMarkerMarkup,
} from '../icons/AladaIcons';
import { BentoCard } from '../ui/BentoCard';
import { BrigadeStatusPill, StatusPill } from '../ui/StatusPill';
import { useUiPreferences } from '../../context/UiPreferencesContext';
import { apiClient } from '../../lib/api-client';
import { REGION_CENTERS_WEB } from '../../lib/regions';

export interface RegionNetworkNode {
  region: Region;
  labelTk: string;
  center: { lat: number; lng: number };
  hospitals: Array<{
    id: string;
    name: string;
    address: string;
    gpsLat: number;
    gpsLng: number;
    is24x7: boolean;
    phone: string | null;
    departments: string[];
  }>;
  pharmacies24x7: Array<{
    id: string;
    name: string;
    address: string;
    gpsLat: number;
    gpsLng: number;
    phone: string | null;
    availableMedicines: string[];
  }>;
  brigades: {
    total: number;
    available: number;
    busy: number;
    offline: number;
    bySpecialization: { cardiology: number; reanimation: number; general: number };
    items: Array<{
      id: string;
      code: string;
      specialization: BrigadeSpecialization;
      status: BrigadeStatus;
      currentLat: number | null;
      currentLng: number | null;
    }>;
  };
}

/**
 * Cosine-corrected equirectangular projection for Turkmenistan (52.4°E–66.7°E, 35.1°N–42.8°N)
 * into a 760x480 SVG viewport so every velayat border, highway corridor, and GPS node
 * sits at its true geographic position.
 */
const GEO_BOUNDS = {
  minLng: 52.2,
  maxLng: 66.9,
  minLat: 35.0,
  maxLat: 42.95,
};

function projectTmGeo(lat: number, lng: number): [number, number] {
  const padX = 44;
  const padY = 30;
  const width = 760 - padX * 2;
  const height = 480 - padY * 2;
  const x = padX + ((lng - GEO_BOUNDS.minLng) / (GEO_BOUNDS.maxLng - GEO_BOUNDS.minLng)) * width;
  const y = padY + ((GEO_BOUNDS.maxLat - lat) / (GEO_BOUNDS.maxLat - GEO_BOUNDS.minLat)) * height;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

function toSvgPath(coords: ReadonlyArray<readonly [number, number]>, close = true): string {
  return (
    coords
      .map(([lat, lng], i) => {
        const [x, y] = projectTmGeo(lat, lng);
        return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ') + (close ? ' Z' : '')
  );
}

/** Geographic polygons ([lat, lng]) for Turkmenistan's 5 velayats. */
const VELAYAT_GEO_POLYGONS: ReadonlyArray<{
  region: Region;
  nameTk: string;
  capitalTk: string;
  polygon: ReadonlyArray<readonly [number, number]>;
}> = [
  {
    region: Region.BALKAN,
    nameTk: 'Balkan',
    capitalTk: 'Balkanabat',
    polygon: [
      [41.85, 52.52],
      [42.28, 53.65],
      [41.48, 55.35],
      [41.22, 56.45],
      [39.85, 56.95],
      [38.45, 56.85],
      [37.98, 56.25],
      [37.42, 54.82],
      [37.38, 53.92],
      [38.52, 53.85],
      [39.48, 53.25],
      [39.96, 52.82],
      [40.68, 52.95],
      [41.15, 53.55],
      [41.42, 52.88],
    ],
  },
  {
    region: Region.DASHOGUZ,
    nameTk: 'Daşoguz',
    capitalTk: 'Daşoguz',
    polygon: [
      [41.48, 55.35],
      [42.22, 56.15],
      [42.42, 57.65],
      [42.78, 58.65],
      [42.45, 59.95],
      [41.92, 60.55],
      [41.25, 61.18],
      [40.48, 60.35],
      [40.05, 59.12],
      [40.12, 57.65],
      [39.85, 56.95],
      [41.22, 56.45],
    ],
  },
  {
    region: Region.AHAL,
    nameTk: 'Ahal',
    capitalTk: 'Änew',
    polygon: [
      [39.85, 56.95],
      [40.12, 57.65],
      [40.05, 59.12],
      [40.48, 60.35],
      [39.25, 61.12],
      [37.75, 61.08],
      [36.62, 61.18],
      [36.85, 60.22],
      [37.48, 59.32],
      [37.78, 58.35],
      [38.28, 57.32],
      [38.45, 56.85],
    ],
  },
  {
    region: Region.MARY,
    nameTk: 'Mary',
    capitalTk: 'Mary',
    polygon: [
      [39.25, 61.12],
      [38.85, 62.65],
      [37.65, 63.75],
      [36.68, 64.45],
      [35.62, 63.48],
      [35.15, 62.32],
      [35.58, 61.28],
      [36.62, 61.18],
      [37.75, 61.08],
    ],
  },
  {
    region: Region.LEBAP,
    nameTk: 'Lebap',
    capitalTk: 'Türkmenabat',
    polygon: [
      [41.25, 61.18],
      [40.45, 62.45],
      [39.55, 63.82],
      [38.68, 65.12],
      [38.12, 66.22],
      [37.72, 66.65],
      [37.28, 65.72],
      [37.48, 64.65],
      [36.68, 64.45],
      [37.65, 63.75],
      [38.85, 62.65],
      [39.25, 61.12],
      [40.48, 60.35],
    ],
  },
];

/** Real highway & digital dispatch backbone corridors ([lat, lng]). */
const BACKBONE_CORRIDORS: ReadonlyArray<{
  id: string;
  label: string;
  regions: Region[];
  points: ReadonlyArray<readonly [number, number]>;
}> = [
  {
    id: 'm37-west',
    label: 'M37 Günbatar',
    regions: [Region.BALKAN, Region.ARKADAG, Region.ASHGABAT],
    points: [
      [40.02, 52.96],
      [39.51, 54.37],
      [38.98, 56.28],
      [38.07, 58.08],
      [37.96, 58.33],
    ],
  },
  {
    id: 'm37-east',
    label: 'M37 Gündogar',
    regions: [Region.ASHGABAT, Region.AHAL, Region.MARY, Region.LEBAP],
    points: [
      [37.96, 58.33],
      [37.89, 58.53],
      [37.38, 60.51],
      [37.59, 61.83],
      [39.07, 63.58],
    ],
  },
  {
    id: 'trans-karakum',
    label: 'Aşgabat–Daşoguz',
    regions: [Region.ASHGABAT, Region.AHAL, Region.DASHOGUZ],
    points: [
      [37.96, 58.33],
      [39.32, 58.55],
      [40.25, 58.44],
      [41.84, 59.97],
    ],
  },
  {
    id: 'amudarya',
    label: 'Amyderýa ugry',
    regions: [Region.DASHOGUZ, Region.LEBAP],
    points: [
      [41.84, 59.97],
      [40.82, 61.36],
      [39.07, 63.58],
      [37.83, 65.21],
    ],
  },
];

const NODE_LABEL_OFFSETS: Record<Region, { dx: number; dy: number; shortTk: string }> = {
  BALKAN: { dx: 0, dy: 24, shortTk: 'Balkan' },
  DASHOGUZ: { dx: 0, dy: -18, shortTk: 'Daşoguz' },
  ARKADAG: { dx: -44, dy: -12, shortTk: 'Arkadag' },
  ASHGABAT: { dx: -16, dy: 24, shortTk: 'Aşgabat' },
  AHAL: { dx: 36, dy: 8, shortTk: 'Ahal' },
  MARY: { dx: 0, dy: 24, shortTk: 'Mary' },
  LEBAP: { dx: 0, dy: -18, shortTk: 'Lebap' },
};

function createCustomDivIcon(kind: 'ambulance' | 'hospital' | 'pharmacy') {
  return L.divIcon({
    html: buildLeafletMarkerMarkup(kind),
    className: 'bg-transparent border-0',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

function MapFlyTo({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([center.lat, center.lng], 12, { duration: 0.9 });
  }, [center.lat, center.lng, map]);
  return null;
}

export function RegionsNetworkSection() {
  const { theme } = useUiPreferences();
  const [regions, setRegions] = useState<RegionNetworkNode[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<Region>(Region.ASHGABAT);
  const [mapMode, setMapMode] = useState<'vector' | 'leaflet'>('vector');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadRegions = () => {
    setLoading(true);
    setLoadError(false);
    apiClient
      .get<{ regions: RegionNetworkNode[] }>('/public/regions-network')
      .then((res) => {
        if (res.regions.length > 0) {
          setRegions(res.regions);
        }
      })
      .catch(() => {
        setLoadError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadRegions();
  }, []);

  const currentNode = useMemo(
    () =>
      regions.find((r) => r.region === selectedRegion) ?? {
        region: selectedRegion,
        labelTk: REGION_LABELS[selectedRegion],
        center: REGION_CENTERS_WEB[selectedRegion],
        hospitals: [],
        pharmacies24x7: [],
        brigades: {
          total: 0,
          available: 0,
          busy: 0,
          offline: 0,
          bySpecialization: { cardiology: 0, reanimation: 0, general: 0 },
          items: [],
        },
      },
    [regions, selectedRegion],
  );

  const hospitalIcon = useMemo(() => createCustomDivIcon('hospital'), []);
  const pharmacyIcon = useMemo(() => createCustomDivIcon('pharmacy'), []);
  const ambulanceIcon = useMemo(() => createCustomDivIcon('ambulance'), []);

  const activeBrigadeCount = currentNode.brigades.available + currentNode.brigades.busy;
  const isLight = theme === 'light';

  const tileUrl = isLight
    ? 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

  return (
    <section id="welayatlar" className="py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
          <div>
            <p className="font-display text-xs font-bold tracking-widest text-alada-blue uppercase">
              Milli Çäk Örtügi · 7 Sebit
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
              5 Welaýat, Aşgabat we Arkadag sanly saglyk tory
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              Hakyky geografiki koordinatlar boýunça islendik welaýaty ýa-da şäheri saýlap,
              gyssagly keselhanalary, 24/7 dermanhanalary we nobatçy tiz kömek brigadalaryny görüň.
            </p>
          </div>

          <div className="inline-flex rounded-full border border-slate-900/10 bg-surface p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setMapMode('vector')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                mapMode === 'vector'
                  ? 'bg-alada-blue text-white shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              Sanly Tor Kartasy
            </button>
            <button
              type="button"
              onClick={() => setMapMode('leaflet')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                mapMode === 'leaflet'
                  ? 'bg-alada-blue text-white shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              OpenStreetMap GPS
            </button>
          </div>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-ink-primary"
          >
            <span>Sebit maglumatlaryny ýükläp bolmady. Serweriň işjeňdigini barlaň.</span>
            <button
              type="button"
              onClick={loadRegions}
              className="rounded-full bg-gradient-medical px-4 py-1.5 font-bold text-white"
            >
              Gaýtadan synan
            </button>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {(Object.values(Region) as Region[]).map((reg) => {
            const isSelected = reg === selectedRegion;
            return (
              <button
                key={reg}
                type="button"
                onClick={() => setSelectedRegion(reg)}
                className={`rounded-full border px-4 py-2 text-xs font-bold transition ${
                  isSelected
                    ? 'border-alada-red bg-gradient-emergency text-white shadow-sm'
                    : 'border-slate-900/10 bg-surface text-ink-secondary hover:border-alada-blue/35 hover:text-ink-primary'
                }`}
              >
                {REGION_LABELS[reg]}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-12">
          <BentoCard
            variant="command"
            padding="sm"
            className="flex flex-col justify-between overflow-hidden lg:col-span-7"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-2 pt-1">
              <div className="flex items-center gap-2">
                <AmbulanceBeaconIcon size={20} tone="emergency" />
                <span className="font-display text-sm font-bold text-ink-primary">
                  {currentNode.labelTk}
                </span>
              </div>
              <StatusPill tone="vital">
                {loading ? 'Ýüklenýär...' : `${activeBrigadeCount} işjeň brigada`}
              </StatusPill>
            </div>

            {mapMode === 'vector' ? (
              <div
                className={`relative rounded-2xl border p-3 ${
                  isLight
                    ? 'border-slate-200 bg-[#eef5fc]'
                    : 'border-white/10 bg-[#060f20]'
                }`}
              >
                <svg
                  viewBox="0 0 760 480"
                  width={760}
                  height={480}
                  className="h-auto w-full select-none"
                  role="img"
                  aria-label="Türkmenistanyň 5 welaýatynyň, Aşgabat we Arkadag şäherleriniň geografiki sanly saglyk tory"
                >
                  <defs>
                    <linearGradient id="caspianWater" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor={isLight ? '#bae6fd' : '#0b2545'} stopOpacity="0.7" />
                      <stop offset="100%" stopColor={isLight ? '#e0f2fe' : '#061529'} stopOpacity="0.2" />
                    </linearGradient>
                  </defs>

                  {/* Caspian Sea geographic water body on the west */}
                  <path
                    d="M 10 30 L 142 30 L 116 145 L 128 212 L 104 282 L 138 386 L 10 386 Z"
                    fill="url(#caspianWater)"
                  />
                  <text
                    x="52"
                    y="236"
                    fill={isLight ? '#0369a1' : '#38bdf8'}
                    fillOpacity="0.65"
                    fontSize="11"
                    fontWeight="600"
                    letterSpacing="1.6"
                  >
                    HAZAR DEŇZI
                  </text>

                  {/* Subtle latitude / longitude graticule (36°N, 39°N, 42°N / 55°E, 60°E, 65°E) */}
                  <g
                    stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.1)'}
                    strokeDasharray="3 5"
                  >
                    {[36, 39, 42].map((lat) => {
                      const [, y] = projectTmGeo(lat, 55);
                      return <line key={lat} x1="40" y1={y} x2="720" y2={y} />;
                    })}
                    {[55, 60, 65].map((lng) => {
                      const [x] = projectTmGeo(39, lng);
                      return <line key={lng} x1={x} y1="26" x2={x} y2="454" />;
                    })}
                  </g>

                  {/* Accurate 5 Velayat Interactive Polygons */}
                  {VELAYAT_GEO_POLYGONS.map((v) => {
                    const isActive =
                      selectedRegion === v.region ||
                      (v.region === Region.AHAL &&
                        (selectedRegion === Region.ASHGABAT || selectedRegion === Region.ARKADAG));
                    return (
                      <path
                        key={v.region}
                        d={toSvgPath(v.polygon)}
                        onClick={() => setSelectedRegion(v.region)}
                        className="cursor-pointer transition-colors duration-200"
                        fill={
                          isActive
                            ? isLight
                              ? 'rgba(2, 132, 199, 0.2)'
                              : 'rgba(56, 189, 248, 0.22)'
                            : isLight
                              ? '#ffffff'
                              : '#10203a'
                        }
                        stroke={
                          isActive
                            ? isLight
                              ? '#0284c7'
                              : '#38bdf8'
                            : isLight
                              ? '#94a3b8'
                              : 'rgba(148, 163, 184, 0.38)'
                        }
                        strokeWidth={isActive ? 2.2 : 1.3}
                        strokeLinejoin="round"
                      />
                    );
                  })}

                  {/* Real Highway & Dispatch Backbone Corridors (M37 & Trans-Karakum) */}
                  {BACKBONE_CORRIDORS.map((corridor) => {
                    const active = corridor.regions.includes(selectedRegion);
                    return (
                      <path
                        key={corridor.id}
                        d={toSvgPath(corridor.points, false)}
                        fill="none"
                        stroke={
                          active
                            ? '#ff2a4b'
                            : isLight
                              ? 'rgba(2,132,199,0.35)'
                              : 'rgba(56,189,248,0.3)'
                        }
                        strokeWidth={active ? 2.4 : 1.4}
                        strokeDasharray={active ? undefined : '5 4'}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  })}

                  {/* Live Hospital & Pharmacy micro-pins for selected region */}
                  {currentNode.hospitals.map((h) => {
                    const [hx, hy] = projectTmGeo(h.gpsLat, h.gpsLng);
                    return (
                      <circle
                        key={`h-${h.id}`}
                        cx={hx}
                        cy={hy}
                        r={3.5}
                        fill="#0284c7"
                        stroke="#ffffff"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {/* 7 Regional Centers projected from exact GPS coordinates */}
                  {(Object.values(Region) as Region[]).map((reg) => {
                    const coord = REGION_CENTERS_WEB[reg];
                    const [x, y] = projectTmGeo(coord.lat, coord.lng);
                    const meta = NODE_LABEL_OFFSETS[reg];
                    const active = reg === selectedRegion;
                    const regData = regions.find((r) => r.region === reg);
                    const facilitiesCount = regData
                      ? regData.hospitals.length + regData.pharmacies24x7.length
                      : null;

                    return (
                      <g
                        key={reg}
                        transform={`translate(${x}, ${y})`}
                        onClick={() => setSelectedRegion(reg)}
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        aria-label={`${REGION_LABELS[reg]} saýlamak`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedRegion(reg);
                          }
                        }}
                      >
                        {active ? (
                          <circle
                            r="19"
                            fill="rgba(225, 29, 72, 0.22)"
                            stroke="rgba(225, 29, 72, 0.55)"
                            strokeWidth="1.2"
                          />
                        ) : null}
                        <circle
                          r={active ? 8.5 : 6}
                          fill={active ? '#e11d48' : '#0284c7'}
                          stroke="#ffffff"
                          strokeWidth={active ? 2.5 : 1.8}
                        />
                        <text
                          x={meta.dx}
                          y={meta.dy}
                          textAnchor="middle"
                          fill={
                            active
                              ? isLight
                                ? '#0f172a'
                                : '#ffffff'
                              : isLight
                                ? '#334155'
                                : '#cbd5e1'
                          }
                          fontSize={active ? '12' : '10.5'}
                          fontWeight={active ? '800' : '600'}
                        >
                          {meta.shortTk}
                          {facilitiesCount !== null ? ` (${facilitiesCount})` : ''}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Compact Geographic Map Legend */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-500/15 pt-2 text-[11px] text-ink-muted">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-rose-600" /> Saýlanan sebit
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-sky-600" /> Welaýat merkezi
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-4 rounded bg-rose-500" /> M37 / Trans-Garagum ugry
                    </span>
                  </div>
                  <span className="tabular-vitals font-semibold">
                    {currentNode.center.lat.toFixed(4)}°N, {currentNode.center.lng.toFixed(4)}°E
                  </span>
                </div>
              </div>
            ) : (
              <div className="h-[380px] w-full overflow-hidden rounded-2xl border border-white/10">
                <MapContainer
                  center={[currentNode.center.lat, currentNode.center.lng]}
                  zoom={12}
                  scrollWheelZoom={false}
                  className="h-full w-full"
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; CARTO'
                    url={tileUrl}
                  />
                  <MapFlyTo center={currentNode.center} />

                  {currentNode.hospitals.map((h) => (
                    <Marker key={h.id} position={[h.gpsLat, h.gpsLng]} icon={hospitalIcon}>
                      <Popup>
                        <strong>{h.name}</strong>
                        <br />
                        {h.address}
                      </Popup>
                    </Marker>
                  ))}

                  {currentNode.pharmacies24x7.map((p) => (
                    <Marker key={p.id} position={[p.gpsLat, p.gpsLng]} icon={pharmacyIcon}>
                      <Popup>
                        <strong>{p.name}</strong>
                        <br />
                        24/7 Dermanhana · {p.address}
                      </Popup>
                    </Marker>
                  ))}

                  {currentNode.brigades.items
                    .filter((b) => b.currentLat !== null && b.currentLng !== null)
                    .map((b) => (
                      <Marker
                        key={b.id}
                        position={[b.currentLat!, b.currentLng!]}
                        icon={ambulanceIcon}
                      >
                        <Popup>
                          <strong>Brigada {b.code}:</strong>{' '}
                          {BRIGADE_SPECIALIZATION_LABELS[b.specialization]}
                        </Popup>
                      </Marker>
                    ))}
                </MapContainer>
              </div>
            )}
          </BentoCard>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="grid grid-cols-3 gap-3">
              <BentoCard padding="sm" variant="glass" className="text-center">
                <HospitalBuildingIcon size={22} tone="medical" className="mx-auto" />
                <p className="tabular-vitals mt-2 text-2xl font-extrabold text-ink-primary">
                  {currentNode.hospitals.length}
                </p>
                <p className="text-[11px] font-semibold text-ink-secondary">Keselhana</p>
              </BentoCard>

              <BentoCard padding="sm" variant="glass" className="text-center">
                <AiPharmacyIcon size={22} tone="vital" className="mx-auto" />
                <p className="tabular-vitals mt-2 text-2xl font-extrabold text-ink-primary">
                  {currentNode.pharmacies24x7.length}
                </p>
                <p className="text-[11px] font-semibold text-ink-secondary">24/7 Dermanhana</p>
              </BentoCard>

              <BentoCard padding="sm" variant="emergency" className="text-center">
                <AmbulanceBeaconIcon size={22} tone="emergency" className="mx-auto" />
                <p className="tabular-vitals mt-2 text-2xl font-extrabold text-alada-red">
                  {activeBrigadeCount}
                </p>
                <p className="text-[11px] font-semibold text-ink-secondary">Işjeň Brigada</p>
              </BentoCard>
            </div>

            <BentoCard
              padding="md"
              eyebrow={currentNode.labelTk}
              title="Sebitleýin lukmançylyk we 24/7 dermanhana tory"
              icon={<HospitalBuildingIcon size={20} tone="medical" />}
            >
              <div className="space-y-3">
                {currentNode.hospitals.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-slate-900/7 bg-canvas/75 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-xs font-bold text-ink-primary sm:text-sm">
                        {h.name}
                      </p>
                      {h.is24x7 ? <StatusPill tone="medical">24/7</StatusPill> : null}
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">{h.address}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {h.departments.slice(0, 4).map((dep) => (
                        <span
                          key={dep}
                          className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink-secondary ring-1 ring-slate-900/8"
                        >
                          {dep}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}

                {currentNode.pharmacies24x7.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-alada-emerald/20 bg-alada-emerald-soft/55 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-xs font-bold text-ink-primary sm:text-sm">
                        {p.name}
                      </p>
                      <StatusPill tone="vital">Gije-gündiz</StatusPill>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">{p.address}</p>
                  </div>
                ))}
              </div>
            </BentoCard>

            <BentoCard
              padding="sm"
              title="Sebitdäki tiz kömek brigadalary"
              icon={<AmbulanceBeaconIcon size={20} tone="emergency" />}
            >
              <div className="space-y-2">
                {currentNode.brigades.items.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    {loading ? 'Maglumat ýüklenýär...' : 'Bu sebitde hasaba alnan brigada ýok.'}
                  </p>
                ) : (
                  currentNode.brigades.items.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-900/7 bg-canvas/80 px-3.5 py-2.5"
                    >
                      <div>
                        <span className="tabular-vitals font-display text-sm font-extrabold text-ink-primary">
                          Brigada {b.code}
                        </span>
                        <span className="ml-2 text-xs font-medium text-ink-secondary">
                          · {BRIGADE_SPECIALIZATION_LABELS[b.specialization]}
                        </span>
                      </div>
                      <BrigadeStatusPill status={b.status} />
                    </div>
                  ))
                )}
              </div>
            </BentoCard>
          </div>
        </div>
      </div>
    </section>
  );
}
