import { HumanAtlas3DCanvas } from './HumanAtlas3DCanvas';

export type BodyPartId =
  | 'HEAD'
  | 'THROAT'
  | 'CHEST'
  | 'STOMACH'
  | 'BACK'
  | 'JOINTS'
  | 'SKIN'
  | 'GENERAL';

export interface BodyZoneMeta {
  id: BodyPartId;
  labelTk: string;
  shortTk: string;
  sampleSymptomsTk: string;
  cx: number;
  cy: number;
}

export const BODY_ZONES: readonly BodyZoneMeta[] = [
  {
    id: 'HEAD',
    labelTk: 'Baş / Kelle we göz',
    shortTk: 'Baş',
    sampleSymptomsTk: 'Baş agyry, baş aýlanma, gulak şuwlamasy',
    cx: 100,
    cy: 34,
  },
  {
    id: 'THROAT',
    labelTk: 'Bokurdak we burun',
    shortTk: 'Bokurdak',
    sampleSymptomsTk: 'Bokurdak agyry, üsgülewük, burun dykylmasy, beden gyzgyny',
    cx: 100,
    cy: 64,
  },
  {
    id: 'CHEST',
    labelTk: 'Döş / Ýürek töweregi',
    shortTk: 'Döş',
    sampleSymptomsTk: 'Döşde gysylma, dem gysmasy, ýürek urşunyň çaltlaşmagy',
    cx: 100,
    cy: 100,
  },
  {
    id: 'STOMACH',
    labelTk: 'Aşgazan we garyn',
    shortTk: 'Aşgazan',
    sampleSymptomsTk: 'Aşgazan agyrysy, ýürek bulanma, iç geçme, suwuklyk ýitgisi',
    cx: 100,
    cy: 140,
  },
  {
    id: 'BACK',
    labelTk: 'Arka we bil',
    shortTk: 'Arka / Bil',
    sampleSymptomsTk: 'Bil agyrysy, arka myşsalarynyň dartylmagy',
    cx: 128,
    cy: 132,
  },
  {
    id: 'JOINTS',
    labelTk: 'Bogunlar we myşsa',
    shortTk: 'Bogunlar',
    sampleSymptomsTk: 'Dyz we bogun agyrysy, çiş, hereketde agyry',
    cx: 82,
    cy: 218,
  },
  {
    id: 'SKIN',
    labelTk: 'Deri, ýara we ýanyk',
    shortTk: 'Deri / Ýara',
    sampleSymptomsTk: 'Ýüzleý kesik, ýeňil ýanyk ýa-da deri gyzarmasy',
    cx: 50,
    cy: 136,
  },
  {
    id: 'GENERAL',
    labelTk: 'Umumy beden / Gyzgyn',
    shortTk: 'Umumy',
    sampleSymptomsTk: 'Beden gyzgyny, gowşaklyk, ysgynsyzlyk we sowuklama',
    cx: 150,
    cy: 136,
  },
];

interface BodyPainMapProps {
  selected: BodyPartId;
  onSelect: (zone: BodyZoneMeta) => void;
}

export function BodyPainMap({ selected, onSelect }: BodyPainMapProps) {
  const activeZone = BODY_ZONES.find((z) => z.id === selected) ?? BODY_ZONES[0];

  return (
    <div className="rounded-3xl border border-slate-500/20 bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-alada-blue">
            Interaktiw Agyry Kartasy
          </p>
          <h3 className="text-sm font-extrabold text-ink-primary">
            Haýsy ýeriňiz agyrýar? (Üstüne basyň)
          </h3>
        </div>
        <span className="rounded-full bg-alada-red/10 px-2.5 py-1 text-[11px] font-bold text-alada-red">
          {activeZone.shortTk}
        </span>
      </div>

      <div className="mt-3 space-y-3">
        {/* Interactive 3D Three.js Anatomical Human Atlas */}
        <HumanAtlas3DCanvas zones={BODY_ZONES} selected={selected} onSelect={onSelect} />

        {/* Zone Quick-Select Pills */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {BODY_ZONES.map((zone) => {
            const isSelected = zone.id === selected;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => onSelect(zone)}
                className={`min-h-10 rounded-2xl border px-2.5 py-2 text-left text-[11px] font-bold transition ${
                  isSelected
                    ? 'border-alada-red bg-alada-red text-white shadow-sm'
                    : 'border-slate-500/20 bg-canvas text-ink-primary hover:border-alada-blue/60 hover:bg-alada-blue-soft'
                }`}
              >
                {zone.shortTk}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
