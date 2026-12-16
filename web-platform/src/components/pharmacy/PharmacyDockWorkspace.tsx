import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AiPharmacyIcon,
  CheckVerifiedIcon,
  ConsultationChatIcon,
  MedicationPillIcon,
  SosBeaconIcon,
} from '../icons/AladaIcons';
import { BentoCard } from '../ui/BentoCard';
import { SpecularButton } from '../ui/SpecularButton';
import { StatusPill } from '../ui/StatusPill';
import { apiClient } from '../../lib/api-client';

export interface DockPharmacyItem {
  id: string;
  name: string;
  regionLabelTk: string;
  address: string;
  phone: string | null;
  is24x7: boolean;
  workingHours: string;
  availableMedicines: string[];
}

export interface CitizenPharmacyOrder {
  id: string;
  orderCode: string;
  facilityId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  medicineName: string;
  quantity: number;
  notes: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'DELIVERING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  facility: { id: string; name: string; phone: string | null };
}

interface PharmacyChatMsg {
  id: string;
  senderRole: 'CITIZEN' | 'PHARMACIST';
  senderName: string;
  message: string;
  createdAt: string;
}

interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  composition: string;
  usageTk: string;
  warningTk: string;
  tag: string;
}

const READY_MEDICINES: readonly CatalogProduct[] = [
  {
    id: 'paracetamol-500',
    name: 'Parasetamol 500 mg (gerdejik)',
    category: 'Gyzgyn we agyry',
    composition: 'Parasetamol 500 mg',
    usageTk: 'Gyzgyn 38.5°C-den ýokary bolanda ýa-da baş/beden agyrysynda 1 gerdejik (6 sagat aralyk).',
    warningTk: 'Günde 4000 mg-dan geçirmäň; bagyr kesellerinde lukman bilen maslahatlaşyň.',
    tag: 'Reseptsiz',
  },
  {
    id: 'ibuprofen-200',
    name: 'Ibuprofen 200 mg',
    category: 'Sowuklama we bogun',
    composition: 'Ibuprofen 200 mg (NYaGP)',
    usageTk: 'Nahardan soň suw bilen, bogun we myşsa agyrylarynda ýa-da gyzgynda.',
    warningTk: 'Aşgazan ýarasy, göwrelilik (3-nji trimestr) we böwrek ýetmezçiliginde gadagan.',
    tag: 'Reseptsiz',
  },
  {
    id: 'regidron',
    name: 'Regidron (suw-duz ergini)',
    category: 'Içgeçme we zäherlenme',
    composition: 'Natriý hlorid, kaliý hlorid, glýukoza',
    usageTk: '1 haltajyk 1 litr gaýnan sowuk suwda eredilip, az-azdan içilýär.',
    warningTk: 'Böwrek ýetmezçiliginde we süýji keselinde seresaply ulanyň.',
    tag: 'Öý apteçkasy',
  },
  {
    id: 'cetirizine-10',
    name: 'Setirizin 10 mg (allergiýa)',
    category: 'Allergiýa',
    composition: 'Setirizin digidrohlorid 10 mg',
    usageTk: 'Günde 1 gezek agşam, gijilewük, asgyrma we allergiki dökünlerde.',
    warningTk: 'Az-kem uky getirip biler; awtoulag sürende ünsli boluň.',
    tag: 'Reseptsiz',
  },
  {
    id: 'activated-charcoal',
    name: 'Aktiwirlenen kömür (sorbent)',
    category: 'Iýmit zäherlenmesi',
    composition: 'Aktiwirlenen kömür 250 mg',
    usageTk: 'Her 10 kg agrama 1 gerdejik, köp suw bilen (beýleki dermanlardan 2 sagat ara).',
    warningTk: 'Aşgazan ganakmasynda ulanylmaýar.',
    tag: 'Gyssagly',
  },
  {
    id: 'panthenol-spray',
    name: 'Pantenol sprey (dekspantenol)',
    category: 'Ýanyk we deri',
    composition: 'Dekspantenol 5%',
    usageTk: 'Ýeňil ýanyklarda we deri gyzarmalarynda günde 2–3 gezek sepilýär.',
    warningTk: 'Çuň açyk ýaralara lukman gözegçiliginde ulanyň.',
    tag: 'Reseptsiz',
  },
];

const FIRST_AID_SUPPLIES: readonly CatalogProduct[] = [
  {
    id: 'tourniquet',
    name: 'Gan saklaýjy žgut (CAT / Esmarh)',
    category: 'Gan akma',
    composition: 'Ýokary berklikli elastik/taktiki žgut',
    usageTk: 'Güýçli arterial gan akmada ýaradan 5–7 sm ýokardan berk baglap, wagtyny ýazyp goýuň.',
    warningTk: 'Tomusda 60 min, gyşda 30 min-den köp saklamaň — derrew 103 (SOS) çagyryň.',
    tag: 'Tiz kömek',
  },
  {
    id: 'sterile-bandage',
    name: 'Steril bint we sargy toplumy',
    category: 'Ýara we şikes',
    composition: '100% pagta steril bint (5m×10sm) + salfetka',
    usageTk: 'Ýarany antiseptik bilen arassalandan soň basyşly steril sargy goýuň.',
    warningTk: 'Gaplamasy açylan binti steril hökmünde ulanmaň.',
    tag: 'Tiz kömek',
  },
  {
    id: 'chlorhexidine',
    name: 'Hlorgeksidin 0.05% (antiseptik)',
    category: 'Dezinfeksiýa',
    composition: 'Hlorgeksidin biglýukonat 0.05%',
    usageTk: 'Kesilen, syrylan ýaralary ýakman arassalamak üçin göni ýuwulýar.',
    warningTk: 'Göze düşmeginden goraň; diňe daşky ulanyş üçin.',
    tag: 'Hökman gerek',
  },
  {
    id: 'bp-monitor',
    name: 'Awto-Tonometr (gan basyşy ölçeýji)',
    category: 'Ýürek-damar',
    composition: 'Sanly manžetly tonometr + puls ölçeýji',
    usageTk: '5 minut dynç alandan soň çep goluň ýürek derejesinde ölçäň; ALADA Watch bilen deňeşdiriň.',
    warningTk: '160/100 mmHg-den ýokary çyksa, gyssagly lukmana ýa-da SOS-a ýüz tutuň.',
    tag: 'Öý gözegçiligi',
  },
  {
    id: 'pulse-oximeter',
    name: 'Pulsoksimetr (SpO₂ we Puls)',
    category: 'Dem alyş',
    composition: 'Barmak optiki SpO₂ datçigi',
    usageTk: 'Süýem barmaga geýdirip 10 sekunt saklaň. Kadaly kislorod: 95–100%.',
    warningTk: 'SpO₂ 92%-den aşak düşse, derrew tiz kömek çagyryň.',
    tag: 'Tiz kömek',
  },
  {
    id: 'burn-gel',
    name: 'Ýanyk üçin sowadyjy gidrogel sargysy',
    category: 'Ýanyk kömegi',
    composition: 'Steril suw esasly gidrogel örtügi',
    usageTk: 'Ýanygy 15 minut salkyn suwda saklandan soň üstüne ýumşak goýuň.',
    warningTk: 'Ýag, krem ýa-da buz göni ýanyga çalmaň.',
    tag: 'Tiz kömek',
  },
];

const ORDER_STATUS_LABEL: Record<CitizenPharmacyOrder['status'], string> = {
  PENDING: 'Garaşylýar',
  CONFIRMED: 'Kabul edildi',
  DELIVERING: 'Ýolda',
  COMPLETED: 'Gowşuryldy',
  CANCELLED: 'Ýatyryldy',
};

interface Props {
  activeTab: 'chat' | 'medicines' | 'first_aid' | 'orders';
  pharmacies: DockPharmacyItem[];
  orders: CitizenPharmacyOrder[];
  isAuthenticated: boolean;
  onRefreshOrders: () => void;
  onQuickOrder: (medicineName: string, pharmacy?: DockPharmacyItem) => void;
  onRequireAuth: (reason: string) => void;
  onOpenChatForFacility: (facilityId: string) => void;
  selectedChatFacilityId: string;
  onSelectChatFacilityId: (id: string) => void;
}

export function PharmacyDockWorkspace({
  activeTab,
  pharmacies,
  orders,
  isAuthenticated,
  onRefreshOrders,
  onQuickOrder,
  onRequireAuth,
  onOpenChatForFacility,
  selectedChatFacilityId,
  onSelectChatFacilityId,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileChatPane, setMobileChatPane] = useState<'pharmacist' | 'ai'>('pharmacist');

  // Direct Pharmacist Chat state
  const activePharmacy =
    pharmacies.find((p) => p.id === selectedChatFacilityId) ?? pharmacies[0] ?? null;
  const [messages, setMessages] = useState<PharmacyChatMsg[]>([]);
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // AI Pharmacy Q&A state
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiHistory, setAiHistory] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([
    {
      role: 'ai',
      text: 'Salam! Islendik derman, dozasy, garşy görkezmeleri ýa-da tiz kömek serişdeleri barada soraň — takyk jogap bereýin.',
    },
  ]);

  const loadChat = useCallback(() => {
    if (!isAuthenticated || !activePharmacy) return;
    apiClient
      .get<{ messages: PharmacyChatMsg[] }>('/pharmacy-ai/chat', {
        facilityId: activePharmacy.id,
      })
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [isAuthenticated, activePharmacy]);

  useEffect(() => {
    if (activeTab === 'chat') {
      loadChat();
      onRefreshOrders();
    } else if (activeTab === 'orders') {
      onRefreshOrders();
    }
  }, [activeTab, loadChat, onRefreshOrders]);

  const handleSendDirectChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth('Aptekaçy bilen göni çat üçin ulgama giriň.');
      return;
    }
    if (!activePharmacy || !chatText.trim()) return;
    setSendingChat(true);
    try {
      const res = await apiClient.post<{ message: PharmacyChatMsg }>('/pharmacy-ai/chat', {
        facilityId: activePharmacy.id,
        message: chatText.trim(),
      });
      setMessages((prev) => [...prev, res.message]);
      setChatText('');
    } finally {
      setSendingChat(false);
    }
  };

  const handleAskPharmacyAi = async (promptOverride?: string) => {
    const q = (promptOverride ?? aiQuestion).trim();
    if (!q || aiLoading) return;
    setAiQuestion('');
    setAiHistory((prev) => [...prev, { role: 'user', text: q }]);
    setAiLoading(true);
    try {
      const res = await apiClient.post<{ reply: string }>('/assistant/chat', {
        message: `Dermanhana we ilkinji kömek soragy: ${q}`,
        lang: 'tk',
      });
      setAiHistory((prev) => [...prev, { role: 'ai', text: res.reply }]);
    } catch {
      setAiHistory((prev) => [
        ...prev,
        {
          role: 'ai',
          text: 'Häzirki wagtda AI baglanyşygy meşgul. Çepdäki göni aptekaçy çatyndan ýa-da taýýar dermanlar bölüminden peýdalanyp bilersiňiz.',
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  if (activeTab === 'chat') {
    return (
      <div className="space-y-4">
        {/* Mobile 2-Tab Switcher (keeps chat focused without endless scrolling on phones) */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-500/15 bg-surface p-1.5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileChatPane('pharmacist')}
            className={`min-h-11 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              mobileChatPane === 'pharmacist'
                ? 'bg-alada-emerald text-white shadow-xs'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Aptekaçy (Sargyt)
          </button>
          <button
            type="button"
            onClick={() => setMobileChatPane('ai')}
            className={`min-h-11 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              mobileChatPane === 'ai'
                ? 'bg-alada-blue text-white shadow-xs'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            AI Farmasewt
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Direct Pharmacist Order & Q&A Chat */}
          <BentoCard
            className={`lg:col-span-7 ${mobileChatPane === 'pharmacist' ? 'block' : 'hidden lg:block'}`}
            padding="md"
            eyebrow="Göni Aptekaçy Çaty · Sargyt Kabul Ediş"
            title={activePharmacy ? activePharmacy.name : 'Dermanhana Çaty'}
            subtitle="Sargytlaryňyz çatda awtomatiki görünýär; aptekaçy kabul edende statusy şol ýerde täzelenýär."
            icon={<ConsultationChatIcon size={22} tone="vital" />}
          >
          <div className="space-y-3 text-xs">
            {/* Pharmacy Switcher Pills */}
            <div className="flex flex-wrap gap-1.5">
              {pharmacies.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectChatFacilityId(p.id)}
                  className={`rounded-full border px-3 py-1 font-bold transition ${
                    activePharmacy?.id === p.id
                      ? 'border-alada-emerald bg-alada-emerald text-white'
                      : 'border-slate-500/20 bg-canvas text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>

            {!isAuthenticated ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-center">
                <p className="font-bold text-ink-primary">
                  Aptekaçy bilen göni çat we sargyt kabul etmek üçin ulgama giriň.
                </p>
                <button
                  type="button"
                  onClick={() => onRequireAuth('Aptekaçy bilen çat açmak üçin ulgama giriň.')}
                  className="mt-2.5 rounded-full bg-alada-emerald px-4 py-1.5 font-bold text-white"
                >
                  Ulgama gir
                </button>
              </div>
            ) : (
              <>
                <div className="max-h-72 space-y-2 overflow-y-auto rounded-2xl border border-slate-500/15 bg-canvas p-3">
                  {messages.length === 0 ? (
                    <p className="py-6 text-center text-ink-muted">
                      Aptekaça derman barada ýazyň ýa-da aşakdan göni sargyt iberiň.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isOrderBubble = m.message.startsWith('Sargyt DR-');
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${
                            m.senderRole === 'CITIZEN' ? 'items-end' : 'items-start'
                          }`}
                        >
                          <span className="text-[10px] text-ink-muted">{m.senderName}</span>
                          <div
                            className={`mt-0.5 max-w-[85%] rounded-2xl px-3.5 py-2 font-medium ${
                              isOrderBubble
                                ? 'border border-amber-400/40 bg-amber-500/15 text-ink-primary'
                                : m.senderRole === 'CITIZEN'
                                  ? 'bg-alada-blue text-white'
                                  : 'border border-alada-emerald/30 bg-alada-emerald-soft text-ink-primary'
                            }`}
                          >
                            {m.message}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendDirectChat} className="flex flex-wrap gap-2">
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Derman ady, mukdary ýa-da soragyňyzy ýazyň..."
                    className="min-w-0 flex-1 rounded-full border border-slate-500/20 bg-surface px-4 py-2.5 text-ink-primary"
                  />
                  <SpecularButton
                    type="submit"
                    size="sm"
                    tone="vital"
                    disabled={sendingChat || !chatText.trim()}
                  >
                    Iber
                  </SpecularButton>
                  {activePharmacy ? (
                    <SpecularButton
                      type="button"
                      size="sm"
                      tone="medical"
                      onClick={() => onQuickOrder('', activePharmacy)}
                    >
                      + Sargyt et
                    </SpecularButton>
                  ) : null}
                </form>
              </>
            )}
          </div>
        </BentoCard>

        {/* Right: AI Medicine & First-Aid Q&A */}
        <BentoCard
          className={`lg:col-span-5 ${mobileChatPane === 'ai' ? 'block' : 'hidden lg:block'}`}
          padding="md"
          eyebrow="AI Farmasewt Sorag-Jogap"
          title="Derman we Tiz Kömek AI Çaty"
          subtitle="Islendik derman ýa-da ilkinji kömek serişdesi barada derrew soraň."
          icon={<AiPharmacyIcon size={22} tone="medical" />}
        >
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {[
                'Öý apteçkasynda näme bolmaly?',
                'Ýanykda ilkinji kömek serişdesi?',
                'Gyzgyn düşüriji dermanlar',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleAskPharmacyAi(q)}
                  className="rounded-full border border-alada-blue/30 bg-alada-blue-soft px-2.5 py-1 text-[10.5px] font-bold text-alada-blue-dark transition hover:brightness-95"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto rounded-2xl border border-slate-500/15 bg-canvas p-3">
              {aiHistory.map((item, idx) => (
                <div
                  key={idx}
                  className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                      item.role === 'user'
                        ? 'bg-alada-blue text-white'
                        : 'border border-slate-500/15 bg-surface text-ink-primary'
                    }`}
                  >
                    {item.text}
                  </div>
                </div>
              ))}
              {aiLoading ? (
                <p className="text-[11px] font-semibold text-ink-muted">AI jogap taýýarlaýar...</p>
              ) : null}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskPharmacyAi();
              }}
              className="flex gap-2"
            >
              <input
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Derman ýa-da serişde barada soraň..."
                className="min-w-0 flex-1 rounded-full border border-slate-500/20 bg-surface px-3.5 py-2.5 text-ink-primary"
              />
              <SpecularButton type="submit" size="sm" tone="medical" disabled={aiLoading || !aiQuestion.trim()}>
                Sora
              </SpecularButton>
            </form>
          </div>
        </BentoCard>
        </div>
      </div>
    );
  }

  if (activeTab === 'medicines' || activeTab === 'first_aid') {
    const isFirstAid = activeTab === 'first_aid';
    const source = isFirstAid ? FIRST_AID_SUPPLIES : READY_MEDICINES;
    const filtered = source.filter(
      (item) =>
        !searchQuery.trim() ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.usageTk.toLowerCase().includes(searchQuery.toLowerCase()),
    );

    return (
      <BentoCard
        padding="lg"
        eyebrow={isFirstAid ? 'Tiz Kömek Apteçkasy' : 'Taýýar Reseptsiz Dermanlar'}
        title={
          isFirstAid
            ? 'Tiz Kömekde Ulanylýan Ilkinji Serişdeler'
            : 'Taýýar Dermanlar we Düzümi'
        }
        subtitle="Islendik serişdäni bir basyşda ýakyn dermanhanadan sargap bilersiňiz."
        icon={
          isFirstAid ? (
            <SosBeaconIcon size={22} tone="emergency" />
          ) : (
            <MedicationPillIcon size={22} tone="vital" />
          )
        }
      >
        <div className="space-y-4">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isFirstAid
                ? 'Serişde gözle (žgut, bint, tonometr, pulsoksimetr)...'
                : 'Derman gözle (parasetamol, ibuprofen, regidron)...'
            }
            className="w-full rounded-2xl border border-slate-500/20 bg-canvas px-4 py-2.5 text-xs text-ink-primary"
          />

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-500/15 bg-canvas p-4 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-extrabold text-ink-primary">
                      {item.name}
                    </h3>
                    <StatusPill tone={isFirstAid ? 'emergency' : 'vital'}>{item.tag}</StatusPill>
                  </div>
                  <p className="text-[11px] font-bold text-alada-blue">{item.category}</p>
                  <p className="text-[11px] text-ink-secondary">
                    <span className="font-bold text-ink-primary">Düzümi:</span> {item.composition}
                  </p>
                  <p className="text-[11px] leading-relaxed text-ink-secondary">
                    <span className="font-bold text-ink-primary">Ulanylyşy:</span> {item.usageTk}
                  </p>
                  <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2 text-[10.5px] text-ink-primary">
                    <strong>Duýduryş:</strong> {item.warningTk}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <SpecularButton
                    size="sm"
                    tone={isFirstAid ? 'emergency' : 'vital'}
                    className="w-full"
                    onClick={() => onQuickOrder(item.name, activePharmacy ?? undefined)}
                  >
                    Sargyt et
                  </SpecularButton>
                </div>
              </div>
            ))}
          </div>
        </div>
      </BentoCard>
    );
  }

  // activeTab === 'orders'
  return (
    <BentoCard
      padding="lg"
      eyebrow={`Şahsy Sargytlar (${orders.length})`}
      title="Meniň Dermanhana Sargytlarym"
      subtitle="Aptekaçy sargydyňyzy kabul edende ýagdaýy şu ýerde we çatda awtomatiki täzelenýär."
      icon={<CheckVerifiedIcon size={22} tone="vital" />}
    >
      {!isAuthenticated ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-center text-xs">
          <p className="font-bold text-ink-primary">Sargytlaryňyzy görmek üçin ulgama giriň.</p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sargytlaryňyzy görmek üçin ulgama giriň.')}
            className="mt-3 rounded-full bg-alada-blue px-4 py-1.5 font-bold text-white"
          >
            Ulgama gir
          </button>
        </div>
      ) : orders.length === 0 ? (
        <p className="py-8 text-center text-xs text-ink-muted">
          Häzirlikçe sargydyňyz ýok. "Taýýar dermanlar" ýa-da "Ilkinji kömek serişdeleri" bölüminden
          sargyt berip bilersiňiz.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {orders.map((o) => (
            <div
              key={o.id}
              className="rounded-2xl border border-slate-500/15 bg-canvas p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display font-extrabold text-ink-primary">
                  {o.orderCode} · {o.medicineName} × {o.quantity}
                </p>
                <StatusPill
                  tone={
                    o.status === 'COMPLETED' || o.status === 'CONFIRMED'
                      ? 'vital'
                      : o.status === 'CANCELLED'
                        ? 'emergency'
                        : 'amber'
                  }
                >
                  {ORDER_STATUS_LABEL[o.status]}
                </StatusPill>
              </div>
              <p className="mt-1.5 font-semibold text-alada-blue">{o.facility.name}</p>
              <p className="text-ink-secondary">Salgy: {o.deliveryAddress}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[10.5px] text-ink-muted">
                  {new Date(o.createdAt).toLocaleString('tk-TM')}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenChatForFacility(o.facilityId)}
                  className="rounded-full border border-alada-emerald/35 bg-alada-emerald-soft px-3 py-1 text-[11px] font-bold text-alada-emerald-dark"
                >
                  Çatda gör
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </BentoCard>
  );
}
