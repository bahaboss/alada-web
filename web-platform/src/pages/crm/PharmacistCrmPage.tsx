import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AladaLogoIcon } from '../../components/icons/AladaIcons';
import { StatusPill } from '../../components/ui/StatusPill';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/api-client';

interface PharmacyOrderItem {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  medicineName: string;
  quantity: number;
  notes: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'DELIVERING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  facility: { id: string; name: string; phone: string | null; workingHours: string; is24x7: boolean };
}

interface PharmacyChatMsg {
  id: string;
  facilityId: string;
  citizenUserId: string;
  senderRole: 'CITIZEN' | 'PHARMACIST';
  senderName: string;
  message: string;
  createdAt: string;
}

interface ChatThread {
  citizenUserId: string;
  citizenName: string;
  facilityId: string;
  lastMessage: string;
  lastAt: string;
  messages: PharmacyChatMsg[];
}

interface WorkspaceData {
  pharmacy: {
    id: string;
    name: string;
    address: string;
    phone: string | null;
    workingHours: string;
    is24x7: boolean;
  } | null;
  orders: PharmacyOrderItem[];
  chatThreads: ChatThread[];
}

const ORDER_STATUS_LABEL: Record<PharmacyOrderItem['status'], string> = {
  PENDING: 'Garaşylýar',
  CONFIRMED: 'Kabul edildi',
  DELIVERING: 'Ýolda',
  COMPLETED: 'Gowşuryldy',
  CANCELLED: 'Ýatyryldy',
};

const ORDER_CODE_RE = /^Sargyt (DR-[A-Z0-9]{6}) · /;

export function PharmacistCrmPage() {
  const { user, logout } = useAuth();
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [activeThreadUserId, setActiveThreadUserId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'orders' | 'chat'>('orders');

  const loadWorkspace = useCallback(() => {
    setError(null);
    apiClient
      .get<WorkspaceData>('/crm/pharmacy/workspace')
      .then((res) => {
        setData(res);
        if (!activeThreadUserId && res.chatThreads[0]) {
          setActiveThreadUserId(res.chatThreads[0].citizenUserId);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Apteka maglumatlary ýüklenmedi'));
  }, [activeThreadUserId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeThread =
    data?.chatThreads.find((t) => t.citizenUserId === activeThreadUserId) ??
    data?.chatThreads[0] ??
    null;

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: PharmacyOrderItem['status'],
  ) => {
    await apiClient.patch(`/crm/pharmacy/orders/${orderId}`, { status });
    setNotice(`Zakaz statusy täzelendi: ${status}`);
    loadWorkspace();
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    await apiClient.post('/crm/pharmacy/chat/reply', {
      facilityId: activeThread.facilityId,
      citizenUserId: activeThread.citizenUserId,
      message: replyText.trim(),
    });
    setReplyText('');
    setNotice('Raýata jogap iberildi!');
    loadWorkspace();
  };

  return (
    <div className="min-h-dvh bg-transparent text-ink-primary">
      <header className="alada-liquid-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <AladaLogoIcon size={34} className="bg-transparent" />
            <div>
              <h1 className="font-display text-base font-extrabold text-ink-primary">
                Aptekaçy Paneli · {data?.pharmacy?.name ?? 'ALADA Dermanhana'}
              </h1>
              <p className="text-[11px] text-ink-muted">
                {user?.email ?? user?.phone} · Iş wagty:{' '}
                {data?.pharmacy?.is24x7 ? '24/7' : (data?.pharmacy?.workingHours ?? '08:00 - 22:00')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadWorkspace}
              className="alada-nav-ghost"
            >
              Täzele
            </button>
            <button
              type="button"
              onClick={logout}
              className="alada-nav-ghost hover:border-alada-red/40 hover:text-alada-red"
            >
              Çykyş
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {notice ? (
          <p className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p className="rounded-2xl border border-rose-400/30 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200">
            {error}
          </p>
        ) : null}

        {/* Mobile Tab Switcher: Orders vs Direct Chat */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-1.5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('orders')}
            className={`min-h-11 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              mobileTab === 'orders' ? 'bg-sky-500 text-white' : 'text-slate-300'
            }`}
          >
            Sargytlar ({data?.orders.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`min-h-11 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
              mobileTab === 'chat' ? 'bg-emerald-500 text-white' : 'text-slate-300'
            }`}
          >
            Çatlar ({data?.chatThreads.length ?? 0})
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Incoming Online Medicine Orders */}
          <div
            className={`alada-bento-surface space-y-3 p-5 sm:p-6 lg:col-span-7 ${
              mobileTab === 'orders' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-extrabold text-ink-primary">
                Gelen Onlaýn Zakazlar ({data?.orders.length ?? 0})
              </h2>
              <StatusPill tone="vital">Onlaýn Kabul</StatusPill>
            </div>

            {!data || data.orders.length === 0 ? (
              <p className="py-6 text-xs text-ink-muted">
                Häzirlikçe täze zakaz ýok. Raýatlar Dermanhana sahypasyndan zakaz berende şu ýerde görner.
              </p>
            ) : (
              <div className="space-y-3">
                {data.orders.map((o) => (
                  <div
                    key={o.id}
                    className="alada-liquid-card-inset p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-ink-primary">
                        {o.orderCode} · {o.medicineName} ({o.quantity} sany)
                      </p>
                      <StatusPill
                        tone={
                          o.status === 'COMPLETED'
                            ? 'vital'
                            : o.status === 'CANCELLED'
                              ? 'emergency'
                              : 'amber'
                        }
                      >
                        {ORDER_STATUS_LABEL[o.status]}
                      </StatusPill>
                    </div>
                    <p className="mt-1 text-slate-300">
                      Müşderi: {o.customerName} · Tel:{' '}
                      <a href={`tel:${o.customerPhone}`} className="text-sky-300 underline">
                        {o.customerPhone}
                      </a>
                    </p>
                    <p className="text-slate-400">Salgy: {o.deliveryAddress}</p>
                    {o.notes ? <p className="mt-1 text-amber-300">Bellik: {o.notes}</p> : null}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(['CONFIRMED', 'DELIVERING', 'COMPLETED', 'CANCELLED'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleUpdateOrderStatus(o.id, st)}
                          className={`rounded-full px-3 py-1 text-[10px] font-bold transition ${
                            o.status === st
                              ? 'bg-sky-500 text-white'
                              : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                          }`}
                        >
                          {ORDER_STATUS_LABEL[st]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Direct Citizen <-> Pharmacist SMS / Chat */}
          <div
            className={`flex-col rounded-3xl border border-white/10 bg-white/5 p-4 sm:p-5 lg:col-span-5 ${
              mobileTab === 'chat' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <h2 className="font-display text-sm font-extrabold text-white">
              Raýatlar bilen Göni SMS / Çat ({data?.chatThreads.length ?? 0})
            </h2>

            {!data || data.chatThreads.length === 0 ? (
              <p className="mt-4 text-xs text-slate-400">
                Häzirlikçe raýatlardan gelen çat soragy ýok.
              </p>
            ) : (
              <div className="mt-3 flex flex-1 flex-col gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {data.chatThreads.map((t) => (
                    <button
                      key={t.citizenUserId}
                      type="button"
                      onClick={() => setActiveThreadUserId(t.citizenUserId)}
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        activeThread?.citizenUserId === t.citizenUserId
                          ? 'bg-emerald-500 text-white'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {t.citizenName}
                    </button>
                  ))}
                </div>

                {activeThread ? (
                  <>
                    <div className="max-h-72 flex-1 space-y-2 overflow-y-auto rounded-2xl border border-white/10 bg-black/30 p-3 text-xs">
                      {activeThread.messages.map((m) => {
                        const code = m.senderRole === 'CITIZEN' ? ORDER_CODE_RE.exec(m.message)?.[1] : undefined;
                        const order = code ? data?.orders.find((o) => o.orderCode === code) : undefined;
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${
                              m.senderRole === 'PHARMACIST' ? 'items-end' : 'items-start'
                            }`}
                          >
                            <span className="text-[10px] text-slate-400">{m.senderName}</span>
                            {order ? (
                              <div className="mt-0.5 w-full max-w-[90%] rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="font-bold text-white">
                                    {order.orderCode} · {order.medicineName} × {order.quantity}
                                  </p>
                                  <StatusPill tone={order.status === 'CANCELLED' ? 'emergency' : order.status === 'PENDING' ? 'amber' : 'vital'}>
                                    {ORDER_STATUS_LABEL[order.status]}
                                  </StatusPill>
                                </div>
                                <p className="mt-1 text-slate-300">{order.deliveryAddress}</p>
                                {order.status === 'PENDING' ? (
                                  <div className="mt-2 flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => void handleUpdateOrderStatus(order.id, 'CONFIRMED')}
                                      className="rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-white"
                                    >
                                      Kabul et
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleUpdateOrderStatus(order.id, 'CANCELLED')}
                                      className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-200"
                                    >
                                      Ýatyr
                                    </button>
                                  </div>
                                ) : order.status === 'CONFIRMED' ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateOrderStatus(order.id, 'DELIVERING')}
                                    className="mt-2 rounded-full bg-sky-500 px-3 py-1 text-[11px] font-extrabold text-white"
                                  >
                                    Ýola ugrat
                                  </button>
                                ) : order.status === 'DELIVERING' ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateOrderStatus(order.id, 'COMPLETED')}
                                    className="mt-2 rounded-full bg-sky-500 px-3 py-1 text-[11px] font-extrabold text-white"
                                  >
                                    Gowşuryldy
                                  </button>
                                ) : null}
                              </div>
                            ) : (
                              <div
                                className={`mt-0.5 max-w-[85%] rounded-2xl px-3 py-2 ${
                                  m.senderRole === 'PHARMACIST'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white/10 text-slate-100'
                                }`}
                              >
                                {m.message}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <form onSubmit={handleSendReply} className="flex gap-2">
                      <input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Raýata derman barada jogap ýazyň..."
                        className="min-w-0 flex-1 rounded-full border border-white/15 bg-black/35 px-4 py-2.5 text-xs text-white"
                      />
                      <button
                        type="submit"
                        className="min-h-10 rounded-full bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white"
                      >
                        Iber
                      </button>
                    </form>
                  </>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
