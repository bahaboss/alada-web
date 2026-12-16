import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BRIGADE_SPECIALIZATION_LABELS,
  REGION_LABELS,
  ROLE_LABELS,
  Region,
  UserRole,
  type BrigadeSpecialization,
  type PublicUser,
} from '@alada/shared';
import {
  AdminVaultShieldIcon,
  AladaLogoIcon,
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  DoctorStethoscopeIcon,
  ShiftCalendarIcon,
} from '../../components/icons/AladaIcons';
import { AdminAiVaultTab } from '../../components/admin/AdminAiVaultTab';
import { AdminFullStatsTab } from '../../components/admin/AdminFullStatsTab';
import { AdminPharmaciesTab } from '../../components/admin/AdminPharmaciesTab';
import { AdminSiteCmsTab } from '../../components/admin/AdminSiteCmsTab';
import { AdminTrainingsTab } from '../../components/admin/AdminTrainingsTab';
import { CitizenRegistryModule } from '../../components/registry/CitizenRegistryModule';
import { BentoCard } from '../../components/ui/BentoCard';
import { StatusPill } from '../../components/ui/StatusPill';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/api-client';

interface AdminOverview {
  staffCounts: { dispatchers: number; doctors: number; totalStaff: number };
  brigades: number;
  shiftsCount: number;
  auditLogsCount: number;
}

interface AdminBrigade {
  id: string;
  code: string;
  specialization: BrigadeSpecialization;
  region: Region;
  status: string;
  facility: { id: string; name: string; region: Region };
}

interface AdminShift {
  id: string;
  shiftDate: string;
  shiftStart: string;
  shiftEnd: string;
  roleLabel: string;
  region: Region;
  brigade: { id: string; code: string; specialization: BrigadeSpecialization } | null;
  staffUser: { id: string; phone: string; email: string | null; role: string; specialization: string | null };
}

interface AuditLogEntry {
  id: string;
  action: string;
  targetEntity: string;
  targetId: string | null;
  details: unknown;
  createdAt: string;
  actor: { id: string; phone: string; email: string | null; role: UserRole; region: Region };
}

export function SecretAdminPage() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<'stats' | 'citizens' | 'pharmacies' | 'trainings' | 'cms' | 'ai' | 'staff' | 'shifts' | 'audit'>('citizens');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [staff, setStaff] = useState<PublicUser[]>([]);
  const [brigades, setBrigades] = useState<AdminBrigade[]>([]);
  const [shifts, setShifts] = useState<AdminShift[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create Staff Form
  const [newStaff, setNewStaff] = useState({
    phone: '+99365',
    email: '',
    password: '',
    role: UserRole.DOCTOR as 'DISPATCHER' | 'DOCTOR',
    specialization: 'Kardiolog',
    region: Region.ASHGABAT as Region,
  });

  // Shift Builder Form
  const todayIso = new Date().toISOString().slice(0, 10);
  const [newShift, setNewShift] = useState({
    staffUserId: '',
    brigadeId: '',
    shiftDate: todayIso,
    shiftPeriod: 'DAY' as 'DAY' | 'NIGHT',
    roleLabel: 'Nobatçy kardiologiýa lukmany',
    region: Region.ASHGABAT as Region,
  });

  const loadAdminData = useCallback(() => {
    setError(null);
    Promise.all([
      apiClient.get<AdminOverview>('/alada-core-admin/overview').then(setOverview),
      apiClient.get<{ staff: PublicUser[] }>('/alada-core-admin/staff').then((res) => {
        setStaff(res.staff);
        const firstNonAdmin = res.staff.find((s) => s.role !== UserRole.ADMIN);
        if (firstNonAdmin) {
          setNewShift((prev) => ({
            ...prev,
            staffUserId: prev.staffUserId || firstNonAdmin.id,
          }));
        }
      }),
      apiClient.get<{ brigades: AdminBrigade[] }>('/alada-core-admin/brigades').then((res) => {
        setBrigades(res.brigades);
        if (res.brigades[0]) {
          setNewShift((prev) => ({
            ...prev,
            brigadeId: prev.brigadeId || res.brigades[0].id,
          }));
        }
      }),
      apiClient
        .get<{ shifts: AdminShift[] }>('/alada-core-admin/shifts')
        .then((res) => setShifts(res.shifts)),
      apiClient
        .get<{ auditLogs: AuditLogEntry[] }>('/alada-core-admin/audit-logs')
        .then((res) => setAuditLogs(res.auditLogs)),
    ]).catch(() => {
      setError('Admin maglumatlaryny ýükläp bolmady. Serwer baglanyşygyny barlaň.');
    });
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiClient.post('/alada-core-admin/staff', newStaff);
      setNewStaff((s) => ({ ...s, phone: '+99365', email: '', password: '' }));
      setNotice('Täze işgär hasaby döredildi we Hereket žurnalyna ýazyldy!');
      loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Işgär döredilende ýalňyşlyk ýüze çykdy');
    }
  };

  const handleToggleStaffActive = async (member: PublicUser) => {
    await apiClient.patch(`/alada-core-admin/staff/${member.id}`, {
      isActive: !member.isActive,
    });
    setNotice(
      member.isActive
        ? `${member.email ?? member.phone} wagtlaýyn öçürildi.`
        : `${member.email ?? member.phone} gaýtadan işjeňleşdirildi.`,
    );
    loadAdminData();
  };

  const handleUpdateStaffRegion = async (member: PublicUser, nextRegion: Region) => {
    await apiClient.patch(`/alada-core-admin/staff/${member.id}`, {
      region: nextRegion,
    });
    setNotice(`Sebit üýtgedildi (${REGION_LABELS[nextRegion]}) we AuditLog ýazyldy.`);
    loadAdminData();
  };

  const handleCreateShift = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const startHour = newShift.shiftPeriod === 'DAY' ? '08:00:00' : '20:00:00';
    const startDate = new Date(`${newShift.shiftDate}T${startHour}.000Z`);
    const endDate = new Date(startDate.getTime() + 12 * 3600 * 1000);

    try {
      await apiClient.post('/alada-core-admin/shifts', {
        staffUserId: newShift.staffUserId,
        brigadeId: newShift.brigadeId || null,
        shiftDate: `${newShift.shiftDate}T00:00:00.000Z`,
        shiftStart: startDate.toISOString(),
        shiftEnd: endDate.toISOString(),
        roleLabel: newShift.roleLabel,
        region: newShift.region,
      });
      setNotice('Täze tiz kömek smeni döredildi we Dispetçer paneli bilen sinhronlandy!');
      loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Smen döredilende ýalňyşlyk ýüze çykdy');
    }
  };

  const handleDeleteShift = async (shiftId: string) => {
    await apiClient.delete(`/alada-core-admin/shifts/${shiftId}`);
    setNotice('Nobatçylyk smeni pozuldy we Hereket žurnalyna ýazyldy.');
    loadAdminData();
  };

  return (
    <div className="min-h-dvh bg-transparent text-ink-primary">
      {/* Secret Admin Vault Header (iPhone 18 Liquid Glass) */}
      <header className="alada-liquid-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <AladaLogoIcon size={34} className="bg-transparent" />
            <div>
              <h1 className="font-display text-base font-extrabold tracking-tight text-ink-primary">
                Dolandyryş Merkezi
              </h1>
              <p className="text-[11px] text-ink-muted">
                {user?.email ?? user?.phone}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="alada-liquid-segment text-xs font-bold">
              {(
                [
                  { id: 'citizens', label: 'Raýatlar & Priwiwka' },
                  { id: 'trainings', label: 'Treningler' },
                  { id: 'stats', label: 'Statistika' },
                  { id: 'pharmacies', label: 'Dermanhanalar' },
                  { id: 'cms', label: 'Saýt & Täzelikler' },
                  { id: 'ai', label: 'AI API Key' },
                  { id: 'staff', label: 'Işgärler' },
                  { id: 'shifts', label: 'Smenler' },
                  { id: 'audit', label: 'Žurnal' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-full px-3.5 py-1.5 transition active:scale-[0.97] ${
                    tab === t.id
                      ? 'bg-gradient-medical text-white shadow-sm'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>


            <button
              type="button"
              onClick={logout}
              className="alada-nav-ghost hover:border-alada-red/40 hover:text-alada-red"
            >
              Howpsuz çykyş
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Vault Metrics Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <BentoCard variant="command" padding="sm">
            <p className="text-[11px] font-semibold text-slate-400">Dispetçerler</p>
            <p className="tabular-vitals mt-1 text-3xl font-extrabold text-sky-300">
              {overview?.staffCounts.dispatchers ?? 0}
            </p>
          </BentoCard>
          <BentoCard variant="command" padding="sm">
            <p className="text-[11px] font-semibold text-slate-400">Lukmanlar</p>
            <p className="tabular-vitals mt-1 text-3xl font-extrabold text-emerald-300">
              {overview?.staffCounts.doctors ?? 0}
            </p>
          </BentoCard>
          <BentoCard variant="command" padding="sm">
            <p className="text-[11px] font-semibold text-slate-400">Smenler / Brigadalar</p>
            <p className="tabular-vitals mt-1 text-3xl font-extrabold text-white">
              {overview?.shiftsCount ?? 0}{' '}
              <span className="text-sm font-semibold text-slate-400">
                / {overview?.brigades ?? 0} brigada
              </span>
            </p>
          </BentoCard>
          <BentoCard variant="command" padding="sm">
            <p className="text-[11px] font-semibold text-slate-400">Hereket žurnaly (AuditLog)</p>
            <p className="tabular-vitals mt-1 text-3xl font-extrabold text-amber-300">
              {overview?.auditLogsCount ?? 0}
            </p>
          </BentoCard>
        </div>

        {notice ? (
          <p className="flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200">
            <CheckVerifiedIcon size={16} tone="vital" />
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200">
            {error}
          </p>
        ) : null}

        {/* ==================== TAB 1: STAFF & ROLE MANAGEMENT ==================== */}
        {tab === 'staff' ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <BentoCard
              variant="command"
              padding="md"
              className="lg:col-span-5"
              eyebrow="Täze hünärmen goşmak"
              title="Işgär hasabyny döretmek"
              icon={<DoctorStethoscopeIcon size={22} tone="medical" />}
            >
              <form onSubmit={handleCreateStaff} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-300">Rol / Wezipe derejesi</label>
                  <select
                    value={newStaff.role}
                    onChange={(e) =>
                      setNewStaff((s) => ({
                        ...s,
                        role: e.target.value as 'DISPATCHER' | 'DOCTOR',
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                  >
                    <option value={UserRole.DOCTOR} className="text-slate-900">
                      Lukman / Brigada hünärmeni (DOCTOR)
                    </option>
                    <option value={UserRole.DISPATCHER} className="text-slate-900">
                      Dispetçer (DISPATCHER)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300">Telefon belgisi *</label>
                  <input
                    required
                    value={newStaff.phone}
                    onChange={(e) => setNewStaff((s) => ({ ...s, phone: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300">E-poçta *</label>
                  <input
                    type="email"
                    required
                    value={newStaff.email}
                    onChange={(e) => setNewStaff((s) => ({ ...s, email: e.target.value }))}
                    placeholder="hunarman@alada.tm"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300">Açar söz *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newStaff.password}
                    onChange={(e) => setNewStaff((s) => ({ ...s, password: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-300">Hünäri</label>
                    <input
                      value={newStaff.specialization}
                      onChange={(e) =>
                        setNewStaff((s) => ({ ...s, specialization: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300">Sebit</label>
                    <select
                      value={newStaff.region}
                      onChange={(e) =>
                        setNewStaff((s) => ({ ...s, region: e.target.value as Region }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                    >
                      {(Object.values(Region) as Region[]).map((r) => (
                        <option key={r} value={r} className="text-slate-900">
                          {REGION_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="mt-2 w-full rounded-full bg-gradient-medical py-2.5 font-display text-xs font-extrabold text-white uppercase"
                >
                  Işgäri döret we AuditLog-a ýaz
                </button>
              </form>
            </BentoCard>

            <BentoCard
              variant="command"
              padding="md"
              className="lg:col-span-7"
              title={`Ulgamdaky işgärler (${staff.length})`}
              icon={<AdminVaultShieldIcon size={22} tone="medical" />}
            >
              <div className="space-y-2.5 text-xs">
                {staff.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-white">
                          {m.email ?? m.phone}
                        </span>
                        <StatusPill
                          tone={
                            m.role === UserRole.ADMIN
                              ? 'emergency'
                              : m.role === UserRole.DISPATCHER
                                ? 'amber'
                                : 'medical'
                          }
                        >
                          {ROLE_LABELS[m.role]}
                        </StatusPill>
                      </div>
                      <p className="mt-0.5 text-slate-300">
                        {m.specialization ?? '—'} · {m.phone}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {m.role !== UserRole.ADMIN ? (
                        <>
                          <select
                            aria-label={`${m.email ?? m.phone} sebiti`}
                            value={m.region}
                            onChange={(e) =>
                              void handleUpdateStaffRegion(m, e.target.value as Region)
                            }
                            className="rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                          >
                            {(Object.values(Region) as Region[]).map((r) => (
                              <option key={r} value={r} className="text-slate-900">
                                {REGION_LABELS[r]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleToggleStaffActive(m)}
                            className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${
                              m.isActive
                                ? 'bg-emerald-500/20 text-emerald-200 hover:bg-rose-500/25 hover:text-rose-200'
                                : 'bg-rose-500/20 text-rose-200 hover:bg-emerald-500/25 hover:text-emerald-200'
                            }`}
                          >
                            {m.isActive ? 'Işjeň (Öçür)' : 'Öçürilen (Aç)'}
                          </button>
                        </>
                      ) : (
                        <StatusPill tone="vital">Esasy Admin</StatusPill>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </BentoCard>
          </div>
        ) : null}

        {/* ==================== TAB 2: AMBULANCE SHIFT BUILDER ==================== */}
        {tab === 'shifts' ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <BentoCard
              variant="command"
              padding="md"
              className="lg:col-span-5"
              eyebrow="Tiz kömek smenleri"
              title="Nobatçylyk smenini düzmek"
              subtitle="5 welaýat + Aşgabat we Arkadag boýunça gündizki ýa-da gijeki nobatçylyk belläň."
              icon={<ShiftCalendarIcon size={22} tone="medical" />}
            >
              <form onSubmit={handleCreateShift} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-300">Işgär / Lukman</label>
                  <select
                    required
                    value={newShift.staffUserId}
                    onChange={(e) => setNewShift((s) => ({ ...s, staffUserId: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                  >
                    {staff.map((m) => (
                      <option key={m.id} value={m.id} className="text-slate-900">
                        {m.email ?? m.phone} ({ROLE_LABELS[m.role]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300">Tiz kömek brigadasy</label>
                  <select
                    value={newShift.brigadeId}
                    onChange={(e) => setNewShift((s) => ({ ...s, brigadeId: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                  >
                    <option value="" className="text-slate-900">
                      Merkezi / Onlaýn nobatçylyk (brigadasyz)
                    </option>
                    {brigades.map((b) => (
                      <option key={b.id} value={b.id} className="text-slate-900">
                        Brigada {b.code} — {BRIGADE_SPECIALIZATION_LABELS[b.specialization]} (
                        {REGION_LABELS[b.region]})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-300">Sene</label>
                    <input
                      type="date"
                      required
                      value={newShift.shiftDate}
                      onChange={(e) => setNewShift((s) => ({ ...s, shiftDate: e.target.value }))}
                      className="tabular-vitals mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300">Sebit</label>
                    <select
                      value={newShift.region}
                      onChange={(e) =>
                        setNewShift((s) => ({ ...s, region: e.target.value as Region }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                    >
                      {(Object.values(Region) as Region[]).map((r) => (
                        <option key={r} value={r} className="text-slate-900">
                          {REGION_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewShift((s) => ({ ...s, shiftPeriod: 'DAY' }))}
                    className={`rounded-xl border py-2 font-bold ${
                      newShift.shiftPeriod === 'DAY'
                        ? 'border-sky-400 bg-sky-500/25 text-white'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    Gündizki (08:00–20:00)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewShift((s) => ({ ...s, shiftPeriod: 'NIGHT' }))}
                    className={`rounded-xl border py-2 font-bold ${
                      newShift.shiftPeriod === 'NIGHT'
                        ? 'border-amber-400 bg-amber-500/25 text-white'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    Gijeki (20:00–08:00)
                  </button>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300">Wezipe belligi</label>
                  <input
                    required
                    value={newShift.roleLabel}
                    onChange={(e) => setNewShift((s) => ({ ...s, roleLabel: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-full bg-gradient-medical py-2.5 font-display text-xs font-extrabold text-white uppercase"
                >
                  Smeni tassykla we ugrat
                </button>
              </form>
            </BentoCard>

            <BentoCard
              variant="command"
              padding="md"
              className="lg:col-span-7"
              title={`Bellenen tiz kömek smenleri (${shifts.length})`}
              icon={<AmbulanceBeaconIcon size={22} tone="emergency" />}
            >
              <div className="space-y-2.5 text-xs">
                {shifts.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3.5"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-white">
                        {s.brigade ? `Brigada ${s.brigade.code}` : 'Merkezi nobatçylyk'} ·{' '}
                        <span className="text-sky-300">{REGION_LABELS[s.region]}</span>
                      </p>
                      <p className="mt-0.5 text-slate-300">
                        {s.roleLabel} — {s.staffUser.email ?? s.staffUser.phone}
                      </p>
                      <p className="tabular-vitals mt-0.5 text-[11px] text-slate-400">
                        {new Date(s.shiftStart).toLocaleString('tk-TM')} →{' '}
                        {new Date(s.shiftEnd).toLocaleTimeString('tk-TM', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteShift(s.id)}
                      className="rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30"
                    >
                      Pozmak
                    </button>
                  </div>
                ))}
              </div>
            </BentoCard>
          </div>
        ) : null}

        {/* ==================== TAB 3: SECURITY AUDIT LOG ==================== */}
        {tab === 'audit' ? (
          <BentoCard
            variant="command"
            padding="md"
            eyebrow="Howpsuzlyk gözegçiligi"
            title="Hereket žurnaly (AuditLog)"
            subtitle="Her bir işgär döredilişi, rol üýtgetmesi, smen täzelenmesi we PIN giriş synanyşygy."
            icon={<AdminVaultShieldIcon size={22} tone="medical" />}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/12 text-[11px] text-slate-400 uppercase">
                    <th className="py-2.5 pr-4">Wagt</th>
                    <th className="py-2.5 pr-4">Ýerine ýetiriji</th>
                    <th className="py-2.5 pr-4">Hereket</th>
                    <th className="py-2.5 pr-4">Bölüm</th>
                    <th className="py-2.5">Jikme-jiklikler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/4">
                      <td className="tabular-vitals py-2.5 pr-4 whitespace-nowrap text-slate-300">
                        {new Date(log.createdAt).toLocaleString('tk-TM')}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-white">
                        {log.actor.email ?? log.actor.phone}
                      </td>
                      <td className="py-2.5 pr-4">
                        <StatusPill
                          tone={
                            log.action.includes('FAILED') || log.action.includes('DELETED')
                              ? 'emergency'
                              : log.action.includes('CREATED') || log.action.includes('SUCCESS')
                                ? 'vital'
                                : 'medical'
                          }
                        >
                          {log.action}
                        </StatusPill>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">{log.targetEntity}</td>
                      <td className="max-w-xs truncate py-2.5 text-[11px] text-slate-400">
                        {typeof log.details === 'string'
                          ? log.details
                          : log.details
                            ? JSON.stringify(log.details)
                            : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </BentoCard>
        ) : null}

        {tab === 'citizens' ? (
          <CitizenRegistryModule apiBasePath="/alada-core-admin/registry" theme="dark" />
        ) : null}
        {tab === 'trainings' ? <AdminTrainingsTab /> : null}
        {tab === 'stats' ? <AdminFullStatsTab /> : null}
        {tab === 'pharmacies' ? <AdminPharmaciesTab /> : null}
        {tab === 'cms' ? <AdminSiteCmsTab /> : null}

        {tab === 'ai' ? (
          <AdminAiVaultTab
            onNotice={(msg) => {
              setError(null);
              setNotice(msg);
            }}
            onError={(msg) => {
              setNotice(null);
              setError(msg);
            }}
          />
        ) : null}
      </main>
    </div>
  );
}
