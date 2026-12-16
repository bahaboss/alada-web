import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { BRAND, REGION_LABELS } from '@alada/shared';
import {
  AladaBrandLockup,
  DoctorStethoscopeIcon,
} from '../icons/AladaIcons';
import { MedicalDisclaimerBanner } from '../ui/MedicalDisclaimerBanner';
import { ensureGsapPlugins, gsap, prefersReducedMotion } from '../../lib/motion';

/**
 * Animated Modern Footer (Turkmen).
 * Includes mandatory medical prototype disclaimer and Staff CRM Portal entry (`/crm/login`).
 */
export function LandingFooter() {
  const footerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    ensureGsapPlugins();

    const ctx = gsap.context(() => {
      gsap.from('.footer-reveal', {
        y: 20,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: footerRef.current,
          start: 'top 88%',
          once: true,
        },
      });
    }, footerRef);

    return () => ctx.revert();
  }, []);

  return (
    <footer
      ref={footerRef}
      className="border-t border-slate-500/15 bg-surface/85 pt-14 pb-16 text-ink-primary backdrop-blur-xl"
    >
      <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
        {/* Mandatory Persistent Medical Safety Disclaimer */}
        <div className="footer-reveal">
          <MedicalDisclaimerBanner />
        </div>

        <div className="footer-reveal grid gap-8 border-b border-slate-900/8 pb-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand Identity (100% Transparent Background) */}
          <div className="space-y-3">
            <div className="bg-transparent" style={{ background: 'transparent' }}>
              <AladaBrandLockup size="md" showSubtitle />
            </div>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Türkmenistanyň ähli 5 welaýatyny, Aşgabat we Arkadag şäherlerini öz içine alýan bitewi
              gyssagly lukmançylyk kömegi we saglyk gözegçilik prototipi.
            </p>
          </div>

          {/* Column 2: Platform Sections */}
          <div className="space-y-2.5">
            <h3 className="font-display text-xs font-bold tracking-wider text-ink-primary uppercase">
              Ekosistema bölümleri
            </h3>
            <ul className="space-y-2 text-xs font-medium text-ink-secondary">
              <li>
                <Link to="/ulgam" className="hover:text-alada-blue">
                  Ulgam we Howpsuzlyk
                </Link>
              </li>
              <li>
                <Link to="/welayatlar" className="hover:text-alada-blue">
                  5 Welaýat, Aşgabat we Arkadag
                </Link>
              </li>
              <li>
                <Link to="/statistika" className="hover:text-alada-blue">
                  Janly Sanly Statistika
                </Link>
              </li>
              <li>
                <Link to="/mobil-sagat" className="hover:text-alada-blue">
                  Alada Mobil we Alada Watch
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Citizen Services */}
          <div className="space-y-2.5">
            <h3 className="font-display text-xs font-bold tracking-wider text-ink-primary uppercase">
              Raýat hyzmatlary
            </h3>
            <ul className="space-y-2 text-xs font-medium text-ink-secondary">
              <li>
                <Link to="/hasaba-dur" className="hover:text-alada-blue">
                  Lukmançylyk kartasyny açmak
                </Link>
              </li>
              <li>
                <Link to="/giris" className="hover:text-alada-blue">
                  Raýat portalyna girmek
                </Link>
              </li>
              <li>
                <Link to="/download" className="hover:text-alada-blue">
                  Mobil we Alada Watch ýükle
                </Link>
              </li>
              <li>
                <Link to="/portal/pharmacy-ai" className="hover:text-alada-blue">
                  24/7 AI Ilkinji Kömek we Gan Donory
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Staff CRM */}
          <div className="space-y-3">
            <h3 className="font-display text-xs font-bold tracking-wider text-ink-primary uppercase">
              Işgärler Portaly
            </h3>

            <Link
              to="/crm/login"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-alada-blue/25 bg-alada-blue-soft px-4 py-2.5 text-xs font-bold text-alada-blue-dark transition hover:bg-alada-blue hover:text-white"
            >
              <DoctorStethoscopeIcon size={18} tone="medical" />
              <span>Lukman, Dispetçer we Aptekaçy CRM</span>
            </Link>
          </div>
        </div>

        {/* Bottom Copyright & Regional Strip */}
        <div className="footer-reveal flex flex-col items-center justify-between gap-3 text-center text-xs text-ink-muted sm:flex-row sm:text-left">
          <p>© 2026 {BRAND.name}: Tiz Kömek we Saglyk Platformasy.</p>
          <p className="text-[11px]">{Object.values(REGION_LABELS).join(' · ')}</p>
        </div>
      </div>
    </footer>
  );
}
