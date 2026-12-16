import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ADMIN_PIN_LENGTH, ROLE_LABELS, UserRole } from '@alada/shared';
import { AdminVaultShieldIcon, DisclaimerAlertIcon } from '../icons/AladaIcons';
import { BentoCard } from '../ui/BentoCard';
import { getHomeRouteForRole, useAuth } from '../../context/AuthContext';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    const loginPath = location.pathname.startsWith('/crm') ? '/crm/login' : '/auth/login';
    return <Navigate to={loginPath} state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

export function RequireRole({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}) {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    const loginPath = location.pathname.startsWith('/crm') ? '/crm/login' : '/auth/login';
    return <Navigate to={loginPath} state={{ from: location.pathname }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const allowedLabels = allowedRoles.map((r) => ROLE_LABELS[r]).join(', ');
    return (
      <main className="mx-auto flex min-h-[80dvh] max-w-lg items-center justify-center p-6">
        <BentoCard
          variant="emergency"
          icon={<DisclaimerAlertIcon size={22} tone="emergency" />}
          eyebrow="Giriş çäklendirilen (RBAC)"
          title="Bu bölüme rugsadyňyz ýok"
          subtitle={`Talap edilýän dereje: ${allowedLabels}. Siziň häzirki derejäňiz: ${ROLE_LABELS[user.role]}.`}
        >
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to={getHomeRouteForRole(user.role)}
              className="rounded-full bg-alada-blue px-4 py-2 text-xs font-bold text-white transition hover:bg-alada-blue-dark"
            >
              Öz iş panelime geçmek
            </Link>
            <button
              type="button"
              onClick={logout}
              className="rounded-full border border-slate-900/14 bg-surface px-4 py-2 text-xs font-semibold text-ink-primary hover:bg-slate-50"
            >
              Başga hasap bilen girmek
            </button>
          </div>
        </BentoCard>
      </main>
    );
  }

  return <>{children}</>;
}

/**
 * Secret Admin Guard for `/alada-core-admin`:
 * - Strictly blocks logged-in non-ADMIN roles (`DOCTOR`, `DISPATCHER`, `CITIZEN`).
 * - Renders frosted-glass stealth login gate (`Email + Password + 6-digit Security PIN`)
 *   calling `POST /api/auth/admin-login` when unauthenticated, or secondary PIN check
 *   when an ADMIN session has not yet verified the 6-digit PIN.
 */
export function RequireSecretAdmin({ children }: { children: ReactNode }) {
  const {
    isAuthenticated,
    user,
    adminPinVerified,
    adminLogin,
    verifyAdminPin,
    logout,
    isLoading,
  } = useAuth();

  const [email, setEmail] = useState('admin@alada.tm');
  const [password, setPassword] = useState('Alada2026!');
  const [pin, setPin] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (isAuthenticated && user && user.role !== UserRole.ADMIN) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-command-dark p-6 text-white">
        <BentoCard
          variant="command"
          className="w-full max-w-md border-rose-500/40"
          icon={<DisclaimerAlertIcon size={24} tone="emergency" />}
          eyebrow="ALADA Core Security · RBAC Gadaganlygy"
          title="Gizlin dolandyryş paneline giriş gadagan"
          subtitle={`Häzirki derejäňiz (${ROLE_LABELS[user.role]}) bu bölüme girmäge ygtyýarly däl.`}
        >
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to={getHomeRouteForRole(user.role)}
              className="rounded-full bg-alada-blue px-4 py-2 text-xs font-bold text-white"
            >
              Öz iş panelime dolanmak
            </Link>
            <button
              type="button"
              onClick={logout}
              className="rounded-full border border-white/15 bg-white/6 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/12"
            >
              Hasapdan çykmak
            </button>
          </div>
        </BentoCard>
      </main>
    );
  }

  if (!isAuthenticated || !user) {
    const handleFullAdminLogin = async (event: FormEvent) => {
      event.preventDefault();
      setErrorMessage(null);
      if (!/^\d{6}$/.test(pin)) {
        setErrorMessage(`Howpsuzlyk PIN-kody takyk ${ADMIN_PIN_LENGTH} sifr bolmaly.`);
        return;
      }
      try {
        await adminLogin({ email: email.trim(), password, pin });
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Admin maglumatlary ýa-da PIN-kod nädogry.',
        );
      }
    };

    return (
      <main className="flex min-h-dvh items-center justify-center bg-command-dark px-4 py-12 text-ink-on-dark">
        <BentoCard
          variant="command"
          padding="lg"
          className="w-full max-w-md"
          icon={<AdminVaultShieldIcon size={24} tone="medical" />}
          eyebrow="ALADA Core Vault · Gizlin Giriş"
          title="Ýokary howpsuzlykly Admin derwezesi"
          subtitle="E-poçta, açar söz we 6 belgili howpsuzlyk PIN-koduny giriziň. Ähli giriş synanyşyklary Hereket žurnalyna (AuditLog) ýazylýar."
        >
          <form onSubmit={handleFullAdminLogin} className="mt-4 space-y-4">
            <div>
              <label htmlFor="vault-email" className="block text-xs font-semibold text-slate-300">
                Admin E-poçtasy
              </label>
              <input
                id="vault-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-white/15 bg-white/6 px-4 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="vault-password" className="block text-xs font-semibold text-slate-300">
                Açar söz
              </label>
              <input
                id="vault-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-white/15 bg-white/6 px-4 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="vault-pin" className="block text-xs font-semibold text-slate-300">
                6 belgili howpsuzlyk PIN-kody
              </label>
              <input
                id="vault-pin"
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={ADMIN_PIN_LENGTH}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="202601"
                className="tabular-vitals mt-1.5 w-full rounded-2xl border border-white/15 bg-white/6 px-4 py-3 text-center text-2xl tracking-[0.5em] text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
              />
            </div>

            {errorMessage ? (
              <p role="alert" className="rounded-xl bg-rose-500/20 px-3 py-2 text-xs text-rose-200">
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isLoading || pin.length !== ADMIN_PIN_LENGTH}
              className="w-full rounded-full bg-gradient-medical px-5 py-3 font-display text-xs font-bold tracking-wide text-white uppercase shadow-md transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? 'Barlanylýar...' : 'Gizlin Admin Paneline Gir'}
            </button>
          </form>
        </BentoCard>
      </main>
    );
  }

  if (!adminPinVerified) {
    const handlePinOnly = async (event: FormEvent) => {
      event.preventDefault();
      setErrorMessage(null);
      if (!/^\d{6}$/.test(pin)) {
        setErrorMessage(`Howpsuzlyk PIN-kody takyk ${ADMIN_PIN_LENGTH} sifr bolmaly.`);
        return;
      }
      try {
        await verifyAdminPin(pin);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'PIN-kod nädogry. Hereket žurnalyna bellik edildi.',
        );
      }
    };

    return (
      <main className="flex min-h-dvh items-center justify-center bg-command-dark p-6 text-ink-on-dark">
        <BentoCard
          variant="command"
          className="w-full max-w-md"
          icon={<AdminVaultShieldIcon size={24} tone="medical" />}
          eyebrow="ALADA Core Security"
          title="Ikinji derejeli PIN tassyklamasy"
          subtitle="Gizlin dolandyryş paneline girmek üçin 6 belgili howpsuzlyk PIN-koduny giriziň."
        >
          <form onSubmit={handlePinOnly} className="mt-4 space-y-4">
            <input
              id="admin-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={ADMIN_PIN_LENGTH}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              className="tabular-vitals w-full rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-center text-2xl tracking-[0.55em] text-white focus:border-sky-400 focus:outline-none"
            />
            {errorMessage ? (
              <p role="alert" className="rounded-xl bg-rose-500/20 px-3 py-2 text-xs text-rose-200">
                {errorMessage}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={isLoading || pin.length !== ADMIN_PIN_LENGTH}
              className="w-full rounded-full bg-gradient-medical px-5 py-3 text-xs font-bold tracking-wide text-white uppercase shadow-md disabled:opacity-50"
            >
              {isLoading ? 'Barlanylýar...' : 'PIN-kody tassyklamak'}
            </button>
          </form>
        </BentoCard>
      </main>
    );
  }

  return <>{children}</>;
}
