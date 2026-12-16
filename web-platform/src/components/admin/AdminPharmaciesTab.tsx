import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import { REGION_LABELS, Region } from '@alada/shared';
import { apiClient } from '../../lib/api-client';
import { StatusPill } from '../ui/StatusPill';

interface AdminPharmacy {
  id: string;
  name: string;
  region: Region;
  regionLabelTk: string;
  address: string;
  phone: string | null;
  is24x7: boolean;
  workingHours: string;
  gpsLat: number;
  gpsLng: number;
  availableMedicines: string[];
}

interface AdminPharmacyOrder {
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
  facility: { id: string; name: string; phone: string | null; region: Region };
}

function CoordinatePicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    },
  });
  return null;
}

export function AdminPharmaciesTab() {
  const [pharmacies, setPharmacies] = useState<AdminPharmacy[]>([]);
  const [orders, setOrders] = useState<AdminPharmacyOrder[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    region: Region.ASHGABAT as Region,
    address: '',
    phone: '+99312',
    gpsLat: 37.9601,
    gpsLng: 58.3261,
    is24x7: true,
    workingHours: '08:00 - 23:00',
    medicinesText: 'Parasetamol 500 mg, Ibuprofen 400 mg, Regidron, Hlorgeksidin, Pantenol',
  });

  const loadAll = useCallback(() => {
    Promise.all([
      apiClient
        .get<{ pharmacies: AdminPharmacy[] }>('/alada-core-admin/cms/pharmacies')
        .then((res) => setPharmacies(res.pharmacies)),
      apiClient
        .get<{ orders: AdminPharmacyOrder[] }>('/alada-core-admin/cms/orders')
        .then((res) => setOrders(res.orders)),
    ]).catch((err) => setError(err instanceof Error ? err.message : 'Maglumat ýüklenmedi'));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: '',
      region: Region.ASHGABAT,
      address: '',
      phone: '+99312',
      gpsLat: 37.9601,
      gpsLng: 58.3261,
      is24x7: true,
      workingHours: '08:00 - 23:00',
      medicinesText: 'Parasetamol 500 mg, Ibuprofen 400 mg, Regidron, Hlorgeksidin, Pantenol',
    });
  };

  const handleSavePharmacy = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const availableMedicines = form.medicinesText
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

    const payload = {
      name: form.name,
      region: form.region,
      address: form.address,
      phone: form.phone,
      gpsLat: Number(form.gpsLat),
      gpsLng: Number(form.gpsLng),
      is24x7: form.is24x7,
      workingHours: form.is24x7 ? '24/7 (Gije-gündiz)' : form.workingHours,
      availableMedicines,
    };

    try {
      if (editingId) {
        await apiClient.patch(`/alada-core-admin/cms/pharmacies/${editingId}`, payload);
        setNotice('Dermanhana maglumatlary üstünlikli täzelendi!');
      } else {
        await apiClient.post('/alada-core-admin/cms/pharmacies', payload);
        setNotice('Täze dermanhana karta koordinatalary bilen goşuldy!');
      }
      resetForm();
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ýatda saklanmady');
    }
  };

  const handleEdit = (p: AdminPharmacy) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      region: p.region,
      address: p.address,
      phone: p.phone ?? '+99312',
      gpsLat: p.gpsLat,
      gpsLng: p.gpsLng,
      is24x7: p.is24x7,
      workingHours: p.workingHours,
      medicinesText: p.availableMedicines.join(', '),
    });
  };

  const handleDelete = async (id: string) => {
    await apiClient.delete(`/alada-core-admin/cms/pharmacies/${id}`);
    setNotice('Dermanhana pozuldy.');
    loadAll();
  };

  const handleOrderStatus = async (
    orderId: string,
    status: AdminPharmacyOrder['status'],
  ) => {
    await apiClient.patch(`/alada-core-admin/cms/orders/${orderId}`, { status });
    setNotice(`Zakaz statusy täzelendi: ${status}`);
    loadAll();
  };

  return (
    <div className="space-y-6">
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

      {/* Add / Edit Pharmacy + Click-to-Pick Leaflet Map */}
      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleSavePharmacy}
          className="space-y-3 rounded-3xl border border-white/10 bg-white/5 p-5 text-xs lg:col-span-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-extrabold text-white">
              {editingId ? 'Dermanhanany Üýtgetmek' : 'Täze Dermanhana Goşmak (El bilen ýa-da Karta)'}
            </h3>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-bold text-slate-300 underline"
              >
                Täze goşmaga geç
              </button>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-bold text-slate-300">Dermanhananyň ady</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="Meselem: Şypa 24/7 Dermanhanasy"
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">Welaýat / Şäher</label>
              <select
                value={form.region}
                onChange={(e) => setForm((s) => ({ ...s, region: e.target.value as Region }))}
                className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
              >
                {Object.values(Region).map((r) => (
                  <option key={r} value={r}>
                    {REGION_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-bold text-slate-300">Salgysy</label>
              <input
                required
                value={form.address}
                onChange={(e) => setForm((s) => ({ ...s, address: e.target.value }))}
                placeholder="Aşgabat, Magtymguly şaýoly 45"
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">Telefon belgisi (Jaň üçin)</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                placeholder="+993 12 45-67-89"
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-bold text-slate-300">GPS Giňlik (Lat)</label>
              <input
                type="number"
                step="0.00001"
                required
                value={form.gpsLat}
                onChange={(e) => setForm((s) => ({ ...s, gpsLat: Number(e.target.value) }))}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">GPS Uzynlyk (Lng)</label>
              <input
                type="number"
                step="0.00001"
                required
                value={form.gpsLng}
                onChange={(e) => setForm((s) => ({ ...s, gpsLng: Number(e.target.value) }))}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2 font-bold text-emerald-300">
              <input
                type="checkbox"
                checked={form.is24x7}
                onChange={(e) => setForm((s) => ({ ...s, is24x7: e.target.checked }))}
              />
              <span>24/7 Gije-gündiz işleýär</span>
            </label>
            {!form.is24x7 ? (
              <input
                value={form.workingHours}
                onChange={(e) => setForm((s) => ({ ...s, workingHours: e.target.value }))}
                placeholder="08:00 - 23:00"
                className="flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            ) : null}
          </div>

          <div>
            <label className="block font-bold text-slate-300">
              Bar bolan dermanlar (otur bilen bölüň)
            </label>
            <textarea
              rows={2}
              value={form.medicinesText}
              onChange={(e) => setForm((s) => ({ ...s, medicinesText: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>

          <button
            type="submit"
            className="rounded-full bg-alada-blue px-5 py-2.5 text-xs font-extrabold text-white hover:brightness-110"
          >
            {editingId ? 'Üýtgeşmeleri Ýatda Sakla' : 'Dermanhanany Goş'}
          </button>
        </form>

        {/* Interactive Map Coordinate Picker */}
        <div className="rounded-3xl border border-white/10 bg-white/5 p-4 lg:col-span-6">
          <p className="mb-2 text-xs font-bold text-sky-300">
            Kartadan koordinata saýlaň (islendik nokada basyň): {form.gpsLat}, {form.gpsLng}
          </p>
          <div className="h-[360px] w-full overflow-hidden rounded-2xl border border-white/15">
            <MapContainer
              center={[form.gpsLat, form.gpsLng]}
              zoom={12}
              className="h-full w-full"
            >
              <TileLayer
                attribution="&copy; OpenStreetMap"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <CoordinatePicker
                onPick={(lat, lng) => setForm((s) => ({ ...s, gpsLat: lat, gpsLng: lng }))}
              />
              <Marker position={[form.gpsLat, form.gpsLng]} />
            </MapContainer>
          </div>
        </div>
      </div>

      {/* Existing Pharmacies Table */}
      <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
        <h3 className="font-display text-sm font-extrabold text-white">
          Hasaba Alnan Dermanhanalar ({pharmacies.length})
        </h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {pharmacies.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-white">{p.name}</p>
                  <p className="text-slate-400">
                    {p.regionLabelTk} · {p.address}
                  </p>
                  <p className="mt-1 text-sky-300">
                    Iş wagty: {p.is24x7 ? '24/7' : p.workingHours} · Tel: {p.phone ?? '—'}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleEdit(p)}
                    className="rounded-full border border-sky-400/40 px-2.5 py-1 text-[11px] font-bold text-sky-300"
                  >
                    Üýtget
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p.id)}
                    className="rounded-full border border-rose-400/40 px-2.5 py-1 text-[11px] font-bold text-rose-300"
                  >
                    Poz
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {p.availableMedicines.slice(0, 6).map((m) => (
                  <span
                    key={m}
                    className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-slate-200"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Online Pharmacy Orders */}
      <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
        <h3 className="font-display text-sm font-extrabold text-white">
          Onlaýn Dermanhana Zakazlary ({orders.length})
        </h3>
        {orders.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            Häzirlikçe onlaýn zakaz ýok. AI Dermanhana sahypasyndan synag zakazy iberip bilersiňiz.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {orders.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    {o.orderCode} · {o.medicineName} ({o.quantity} sany)
                  </p>
                  <p className="text-slate-300">
                    Müşderi: {o.customerName} ({o.customerPhone}) · Salgy: {o.deliveryAddress}
                  </p>
                  <p className="text-sky-300">Dermanhana: {o.facility.name}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill
                    tone={
                      o.status === 'COMPLETED'
                        ? 'vital'
                        : o.status === 'CANCELLED'
                          ? 'emergency'
                          : 'amber'
                    }
                  >
                    {o.status}
                  </StatusPill>
                  {(['CONFIRMED', 'DELIVERING', 'COMPLETED', 'CANCELLED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleOrderStatus(o.id, st)}
                      className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-alada-blue"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
