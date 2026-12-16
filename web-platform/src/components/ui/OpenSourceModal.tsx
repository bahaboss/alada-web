import { OpenSourceLayersIcon, CheckVerifiedIcon } from '../icons/AladaIcons';
import { GlassModal } from './GlassModal';
import { StatusPill } from './StatusPill';

export interface OpenSourceModalProps {
  open: boolean;
  onClose: () => void;
}

interface OpenSourceCredit {
  name: string;
  license: string;
  purposeTk: string;
  url: string;
}

const OPEN_SOURCE_CREDITS: readonly OpenSourceCredit[] = [
  {
    name: 'OpenStreetMap & CartoDB Positron',
    license: 'ODbL 1.0 / CC BY 3.0',
    purposeTk: 'Türkmenistanyň 5 welaýatynyň, Aşgabat we Arkadag şäherleriniň açyk kartografiýa gatlaklary',
    url: 'https://www.openstreetmap.org/copyright',
  },
  {
    name: 'Leaflet & React-Leaflet',
    license: 'BSD-2-Clause / BlueOak-1.0.0',
    purposeTk: 'Interaktiw GPS karta, tiz kömek brigadalary, SOS we garry-ýaşulular gatlaklary',
    url: 'https://leafletjs.com',
  },
  {
    name: 'Project OSRM (Open Source Routing Machine)',
    license: 'BSD-2-Clause',
    purposeTk: 'Tiz kömek brigadalary üçin real köçe marşrutlary we awtomatik oflaýn Haversine ETA ätiýaçlygy',
    url: 'https://project-osrm.org',
  },
  {
    name: 'Socket.IO',
    license: 'MIT',
    purposeTk: 'SOS çagyryşlarynyň, telemetriýanyň we dispetçer paneliniň hakyky wagtda sinhronizasiýasy',
    url: 'https://socket.io',
  },
  {
    name: 'React 19 & React Router',
    license: 'MIT',
    purposeTk: 'Web platforma, Raýat portaly we 3 sany CRM dolandyryş paneliniň interfeýs binýady',
    url: 'https://react.dev',
  },
  {
    name: 'Prisma ORM & SQLite',
    license: 'Apache-2.0 / Public Domain',
    purposeTk: 'Ygtybarly we göçme relýasion maglumat bazasynyň gurluşy',
    url: 'https://www.prisma.io',
  },
  {
    name: 'Tailwind CSS & Recharts & GSAP',
    license: 'MIT / Standard No-Charge',
    purposeTk: '2026-njy ýylyň medisina dizaýn ulgamy, gan basyşy grafikleri we 60fps animasiýalar',
    url: 'https://tailwindcss.com',
  },
];

export function OpenSourceModal({ open, onClose }: OpenSourceModalProps) {
  return (
    <GlassModal
      open={open}
      onClose={onClose}
      maxWidth="xl"
      icon={<OpenSourceLayersIcon size={22} tone="medical" />}
      title="Açyk çeşmeler"
      subtitle="ALADA sanly saglygy goraýyş ulgamynda ulanylýan açyk çeşmeli tehnologiýalar we ygtyýarnamalar"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-alada-blue px-5 py-2 text-xs font-semibold text-white transition hover:bg-alada-blue-dark"
        >
          Düşnükli, ýapmak
        </button>
      }
    >
      <div className="space-y-3">
        {OPEN_SOURCE_CREDITS.map((item) => (
          <div
            key={item.name}
            className="flex flex-col gap-1.5 rounded-2xl border border-slate-900/8 bg-surface/90 p-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CheckVerifiedIcon size={16} tone="vital" />
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-display text-sm font-bold text-ink-primary underline-offset-2 hover:text-alada-blue hover:underline"
                >
                  {item.name}
                </a>
              </div>
              <p className="text-xs text-ink-secondary">{item.purposeTk}</p>
            </div>
            <StatusPill tone="medical" className="self-start sm:self-center">
              {item.license}
            </StatusPill>
          </div>
        ))}
      </div>
    </GlassModal>
  );
}
