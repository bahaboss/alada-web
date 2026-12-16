import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AladaBrandLockup, CloseCrossIcon } from '../icons/AladaIcons';
import { AccessibilityToggleButton } from '../../context/AccessibilityContext';
import { getHomeRouteForRole, useAuth } from '../../context/AuthContext';
import {
  UiQuickControls,
  useUiPreferences,
  type UiTranslationKey,
} from '../../context/UiPreferencesContext';

const NAV_ROUTES: ReadonlyArray<{ to: string; end?: boolean; labelKey: UiTranslationKey }> = [
  { to: '/', end: true, labelKey: 'nav.home' },
  { to: '/ulgam', labelKey: 'nav.system' },
  { to: '/welayatlar', labelKey: 'nav.regions' },
  { to: '/mobil-sagat', labelKey: 'nav.mobileWatch' },
  { to: '/statistika', labelKey: 'nav.stats' },
];

/**
 * Unobtrusive Top Corner Bar + Right-Side Apple Liquid Glass Drawer Navigation.
 * Left: Pure floating transparent ALADA brand lockup.
 * Right: Compact quick controls + A11y + Auth/Portal CTA + Menu trigger opening from the right.
 * Security rule: NEVER include any visible link to `/alada-core-admin`.
 */
export function FloatingNavbar() {
  const { isAuthenticated, user } = useAuth();
  const { t } = useUiPreferences();
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [overDarkHero, setOverDarkHero] = useState(pathname === '/');

  useEffect(() => {
    setDrawerOpen(false);
    if (pathname !== '/') {
      setOverDarkHero(false);
      return;
    }
    const update = () => {
      setOverDarkHero(window.scrollY < window.innerHeight * 0.8);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  return (
    <>
      <header className="alada-floating-header pointer-events-none fixed inset-x-0 top-3.5 z-40 sm:top-5">
        <div className="flex w-full items-center justify-between gap-3 px-4 sm:px-7 lg:px-8">
          {/* Left Corner: Pure Floating Transparent ALADA Brand */}
          <Link
            to="/"
            onClick={() => setDrawerOpen(false)}
            className={`pointer-events-auto group flex items-center rounded-xl bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              overDarkHero ? 'alada-cinema-dark' : ''
            }`}
            style={{ background: 'transparent' }}
          >
            <AladaBrandLockup
              size="md"
              className="transition-opacity duration-200 group-hover:opacity-90"
            />
          </Link>

          {/* Right Corner: [A11y] + [Auth/Portal] + [Menýu] (Dil/Tema/Kursor inside Menýu drawer) */}
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="hidden sm:flex sm:items-center">
              <AccessibilityToggleButton />
            </div>

            {isAuthenticated && user ? (
              <Link
                to={getHomeRouteForRole(user.role)}
                title={t('nav.myPortal')}
                aria-label={t('nav.myPortal')}
                className="alada-nav-cta-solid"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="8.5" r="3.75" stroke="currentColor" strokeWidth="1.9" />
                  <path
                    d="M5 19.5C5.9 16.3 8.6 14.5 12 14.5C15.4 14.5 18.1 16.3 19 19.5"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="hidden md:inline">{t('nav.myPortal')}</span>
              </Link>
            ) : (
              <>
                <Link to="/auth/login" className="alada-nav-ghost hidden md:inline-flex">
                  {t('nav.login')}
                </Link>
                <Link to="/auth/register" className="alada-nav-cta-solid">
                  <span>{t('nav.register')}</span>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-expanded={drawerOpen}
              aria-controls="alada-side-drawer"
              aria-label={drawerOpen ? 'Gapdal menýuny ýapmak' : 'Gapdal menýuny açmak'}
              className="alada-liquid-glass inline-flex h-10 items-center gap-2 rounded-full border border-sky-400/25 px-4 text-xs font-bold text-ink-primary transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400/55 hover:shadow-[0_8px_22px_-6px_rgba(14,165,233,0.42)] active:scale-[0.97]"
            >
              {drawerOpen ? (
                <CloseCrossIcon size={18} />
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 7H20M8 12H20M4 17H20"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <span className="hidden sm:inline">Menýu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Right-Side Apple Liquid Glass Drawer (Portal z-[1500], centered nav links) */}
      {typeof document !== 'undefined'
        ? createPortal(
            <div
              className={`fixed inset-0 z-[1500] transition-opacity duration-300 ${
                drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
              }`}
              aria-hidden={!drawerOpen}
            >
              <div
                className="fixed inset-0 bg-[#020612]/45 backdrop-blur-xs"
                onClick={() => setDrawerOpen(false)}
              />

              <aside
                id="alada-side-drawer"
                aria-label="Esasy nawigasiýa gapdal paneli"
                className={`alada-liquid-glass fixed top-3 right-3 bottom-3 flex w-[min(320px,calc(100vw-24px))] flex-col justify-between rounded-[28px] p-5 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  drawerOpen ? 'translate-x-0' : 'translate-x-[115%]'
                }`}
              >
                <div className="space-y-6 overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-slate-500/15 pb-4">
                    <Link
                      to="/"
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-center bg-transparent"
                      style={{ background: 'transparent' }}
                    >
                      <AladaBrandLockup size="md" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      aria-label="Menýuny ýapmak"
                      className="inline-flex size-10 items-center justify-center rounded-full border border-slate-500/15 bg-white/[0.06] text-ink-primary transition hover:bg-white/15"
                    >
                      <CloseCrossIcon size={20} />
                    </button>
                  </div>

                  <nav aria-label="Esasy bölümler" className="flex flex-col gap-1.5">
                    {NAV_ROUTES.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setDrawerOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center justify-center rounded-2xl px-4 py-3 text-center font-display text-sm transition ${
                            isActive
                              ? 'bg-sky-500/18 font-extrabold text-sky-400 ring-1 ring-sky-400/40'
                              : 'font-semibold text-ink-primary hover:bg-slate-500/10'
                          }`
                        }
                      >
                        <span>{t(item.labelKey)}</span>
                      </NavLink>
                    ))}
                    <NavLink
                      to="/download"
                      onClick={() => setDrawerOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-center rounded-2xl px-4 py-3 text-center font-display text-sm transition ${
                          isActive
                            ? 'bg-sky-500/18 font-extrabold text-sky-400 ring-1 ring-sky-400/40'
                            : 'font-semibold text-ink-secondary hover:bg-slate-500/10 hover:text-ink-primary'
                        }`
                      }
                    >
                      <span>Mobil we Wear OS ýükle</span>
                    </NavLink>
                  </nav>
                </div>

                <div className="space-y-3 border-t border-slate-500/15 pt-4">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <AccessibilityToggleButton />
                  </div>

                  {isAuthenticated && user ? (
                    <Link
                      to={getHomeRouteForRole(user.role)}
                      onClick={() => setDrawerOpen(false)}
                      className="alada-nav-cta-solid !w-full"
                    >
                      <span>{t('nav.myPortal')}</span>
                    </Link>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        to="/auth/login"
                        onClick={() => setDrawerOpen(false)}
                        className="alada-nav-ghost !w-full"
                      >
                        {t('nav.login')}
                      </Link>
                      <Link
                        to="/auth/register"
                        onClick={() => setDrawerOpen(false)}
                        className="alada-nav-cta-solid !w-full"
                      >
                        {t('nav.register')}
                      </Link>
                    </div>
                  )}
                </div>
              </aside>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
