import { useCallback, useEffect, useState } from 'react';
import {
  BLOOD_TYPE_LABELS,
  BloodType,
  DonationStatus,
  REGION_LABELS,
  Region,
} from '@alada/shared';
import {
  BloodDropIcon,
  HospitalBuildingIcon,
} from '../../components/icons/AladaIcons';
import {
  BloodDonorMapExplorer,
  type BloodDonorRichItem,
} from '../../components/blood/BloodDonorMapExplorer';
import { BentoCard } from '../../components/ui/BentoCard';
import { StatusPill } from '../../components/ui/StatusPill';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/api-client';

type DonorNetworkItem = BloodDonorRichItem;

interface BloodCenter {
  id: string;
  name: string;
  region: Region;
  address: string;
  phone: string | null;
}

interface MyDonation {
  id: string;
  bloodType: BloodType;
  region: Region;
  isAvailableUrgent: boolean;
  status: DonationStatus;
}

export function BloodDonationPage() {
  const { user, profile } = useAuth();
  const [filterRegion, setFilterRegion] = useState<string>('');
  const [filterBlood, setFilterBlood] = useState<string>('');
  const [myDonation, setMyDonation] = useState<MyDonation | null>(null);
  const [donorNetwork, setDonorNetwork] = useState<DonorNetworkItem[]>([]);
  const [bloodCenters, setBloodCenters] = useState<BloodCenter[]>([]);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadData = useCallback(() => {
    setLoadError(false);
    apiClient
      .get<{
        myDonation: MyDonation | null;
        donorNetwork: DonorNetworkItem[];
        bloodCenters: BloodCenter[];
      }>('/citizen/blood-donations', {
        region: filterRegion || undefined,
        bloodType: filterBlood || undefined,
      })
      .then((res) => {
        setMyDonation(res.myDonation);
        setDonorNetwork(res.donorNetwork);
        setBloodCenters(res.bloodCenters);
      })
      .catch(() => setLoadError(true));
  }, [filterRegion, filterBlood]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isDonorActive = myDonation?.status === DonationStatus.ACTIVE;

  const handleToggleDonor = async () => {
    setSaving(true);
    try {
      const nextStatus = isDonorActive ? DonationStatus.PAUSED : DonationStatus.ACTIVE;
      await apiClient.post('/citizen/blood-donations', {
        bloodType: myDonation?.bloodType ?? profile?.bloodType ?? BloodType.O_POS,
        region: myDonation?.region ?? profile?.region ?? user?.region ?? Region.ASHGABAT,
        isAvailableUrgent: true,
        status: nextStatus,
      });
      loadData();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-xs font-semibold text-ink-primary"
        >
          <span>Gan donorçylygy maglumatlaryny ýükläp bolmady. Baglanyşygy barlaň.</span>
          <button
            type="button"
            onClick={loadData}
            className="rounded-full bg-gradient-medical px-4 py-1.5 text-xs font-bold text-white"
          >
            Gaýtadan synan
          </button>
        </div>
      ) : null}

      {/* Hero Donor Toggle Card */}
      <BentoCard
        variant="emergency"
        padding="lg"
        eyebrow="Meýletin Gan Donorçylyk Ulgamy"
        title="Gan Donorçylygy: Ömür halas ediji tor"
        subtitle="Sebitiňizde gyssagly gan zerurlygy ýüze çykanda keselhana gan merkezlerine tiz habar berilýär."
        icon={<BloodDropIcon size={24} tone="emergency" />}
        headerAction={
          <StatusPill tone={isDonorActive ? 'vital' : 'neutral'} pulse={isDonorActive}>
            {isDonorActive ? 'Işjeň Donor' : 'Hasaba durulmadyk'}
          </StatusPill>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-alada-red/15 bg-surface p-4">
          <div className="space-y-1 text-xs">
            <p className="font-display text-sm font-bold text-ink-primary">
              Siziň gan toparyňyz:{' '}
              <span className="tabular-vitals text-alada-red">
                {BLOOD_TYPE_LABELS[myDonation?.bloodType ?? profile?.bloodType ?? BloodType.O_POS]}
              </span>{' '}
              · {REGION_LABELS[myDonation?.region ?? profile?.region ?? Region.ASHGABAT]}
            </p>
            <p className="text-ink-secondary">
              {isDonorActive
                ? 'Gyssagly çagyryşlar üçin meýletin donor sanawynda işjeň durýarsyňyz.'
                : 'Bir basyşda sebitiňizdäki meýletin gan donorlarynyň sanawyna goşulyň.'}
            </p>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleToggleDonor()}
            className={`inline-flex items-center gap-2 rounded-full px-6 py-3 font-display text-xs font-extrabold uppercase transition ${
              isDonorActive
                ? 'border border-slate-900/15 bg-canvas text-ink-primary hover:bg-slate-200/70'
                : 'bg-gradient-emergency text-white shadow-[var(--shadow-sos)] hover:brightness-105'
            }`}
          >
            <BloodDropIcon size={17} className={isDonorActive ? '' : 'brightness-200'} />
            <span>
              {saving
                ? 'Ýatda saklanýar...'
                : isDonorActive
                  ? 'Donorlygy wagtlaýyn togtat'
                  : 'Donor bolup ýazyl'}
            </span>
          </button>
        </div>

        {/* Interactive Donor Map + Roman Numeral Blood Filter + Health Card */}
        <div className="mt-5">
          <BloodDonorMapExplorer
            donors={donorNetwork}
            selectedBlood={filterBlood}
            onSelectBlood={setFilterBlood}
            selectedRegion={filterRegion}
            onSelectRegion={setFilterRegion}
          />
        </div>
      </BentoCard>

      {/* Hospital Blood Centers */}
      <BentoCard
        title="Gan Kabul Ediş Merkezleri"
        subtitle="Resmi hassahana gan banklary"
        icon={<HospitalBuildingIcon size={20} tone="medical" />}
      >
        <div className="grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {bloodCenters.slice(0, 6).map((h) => (
            <div
              key={h.id}
              className="rounded-2xl border border-slate-900/8 bg-canvas p-3"
            >
              <p className="font-display font-bold text-ink-primary">{h.name}</p>
              <p className="mt-0.5 text-ink-secondary">
                  {REGION_LABELS[h.region]} · {h.address}
                </p>
                {h.phone ? (
                  <p className="tabular-vitals mt-1 font-semibold text-alada-blue-dark">
                    Tel: {h.phone}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </BentoCard>
    </div>
  );
}
