import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { translateOfflineText } from '../i18n/offlineTranslations';

export type UiTheme = 'dark' | 'light';
export type UiLang = 'tk' | 'ru' | 'en';

export type UiTranslationKey =
  | 'nav.home'
  | 'nav.system'
  | 'nav.emergency'
  | 'nav.regions'
  | 'nav.mobileWatch'
  | 'nav.stats'
  | 'nav.login'
  | 'nav.register'
  | 'nav.myPortal'
  | 'hero.scene1Eyebrow'
  | 'hero.scene1Title'
  | 'hero.scene1Sub'
  | 'hero.scene2Eyebrow'
  | 'hero.scene2Title'
  | 'hero.scene2Sub'
  | 'hero.scene3Eyebrow'
  | 'hero.scene3Title'
  | 'hero.scene3Sub'
  | 'hero.ctaRegister'
  | 'hero.ctaRegions'
  | 'hero.pillarsHeading'
  | 'portal.overview'
  | 'portal.pharmacyAi'
  | 'portal.wards'
  | 'portal.appointments'
  | 'portal.bloodDonation'
  | 'portal.sosButton'
  | 'portal.logout'
  | 'portal.services'
  | 'auth.loginTitle'
  | 'auth.loginSub'
  | 'auth.loginButton'
  | 'auth.backHome'
  | 'auth.staffCrm'
  | 'controls.cursorOn'
  | 'controls.cursorOff'
  | 'controls.lightMode'
  | 'controls.darkMode';

const DICTIONARY: Record<UiLang, Record<UiTranslationKey, string>> = {
  tk: {
    'nav.home': 'Baş sahypa',
    'nav.system': 'Ulgam',
    'nav.emergency': 'Tiz Kömek',
    'nav.regions': '5 Welaýat',
    'nav.mobileWatch': 'Mobil we Sagat',
    'nav.stats': 'Statistika',
    'nav.login': 'Ulgama gir',
    'nav.register': 'Hasaba dur',
    'nav.myPortal': 'Şahsy otagym',
    'hero.scene1Eyebrow': '24/7 Tiz Kömek Platformasy',
    'hero.scene1Title': 'Her sekunt gymmat.',
    'hero.scene1Sub': 'Bir basyşda iň ýakyn tiz kömek brigadasy ýola düşýär.',
    'hero.scene2Eyebrow': 'Alada Watch Awto-SOS',
    'hero.scene2Title': 'Özbaşdak gyssagly gorag.',
    'hero.scene2Sub': 'Gan basyşy üýtgände ýa-da ýykylanda tiz kömek we hossar derrew habardar bolýar.',
    'hero.scene3Eyebrow': '5 Welaýat · Aşgabat · Arkadag',
    'hero.scene3Title': 'Maşgalaňyz elmydama gözegçilikde.',
    'hero.scene3Sub': 'Akylly sagat, ykjam telefon we keselhana bir bitewi tiz kömek ulgamynda.',
    'hero.ctaRegister': 'Hasaba dur',
    'hero.ctaRegions': 'Sebitler tory',
    'hero.pillarsHeading': 'Bir sekuntda tiz kömek, elmydama ýanyňyzda.',
    'portal.overview': 'Umumy saglyk paneli',
    'portal.pharmacyAi': 'AI Dermanhana we Hassahana',
    'portal.wards': 'Hossarlyk we Alada Tiz Kömek',
    'portal.appointments': 'Lukmana hasaba durmak',
    'portal.bloodDonation': 'Gan donorçylygy',
    'portal.sosButton': 'Tiz Kömek SOS',
    'portal.logout': 'Hasapdan çykmak',
    'portal.services': 'Hyzmatlar',
    'auth.loginTitle': 'ALADA Ulgamyna Giriş',
    'auth.loginSub': 'Lukmançylyk kartaňyza we hossarlyk edýän ýaşulularyňyza geçmek üçin maglumatlaryňyzy giriziň.',
    'auth.loginButton': 'Ulgama gir',
    'auth.backHome': 'Baş sahypa',
    'auth.staffCrm': 'Işgärler girişi',
    'controls.cursorOn': 'Kursor: Açyk',
    'controls.cursorOff': 'Kursor: Öçük',
    'controls.lightMode': 'Ýagty reňk',
    'controls.darkMode': 'Garaňky reňk',
  },
  ru: {
    'nav.home': 'Главная',
    'nav.system': 'Система',
    'nav.emergency': 'Скорая помощь',
    'nav.regions': '5 Велаятов',
    'nav.mobileWatch': 'Мобильное и Часы',
    'nav.stats': 'Статистика',
    'nav.login': 'Войти',
    'nav.register': 'Регистрация',
    'nav.myPortal': 'Личный кабинет',
    'hero.scene1Eyebrow': 'Цифровая Скорая Помощь 24/7',
    'hero.scene1Title': 'Каждая секунда важна.',
    'hero.scene1Sub': 'Ближайшая бригада скорой помощи выезжает в одно нажатие.',
    'hero.scene2Eyebrow': 'Alada Watch Авто-SOS',
    'hero.scene2Title': 'Автоматическая экстренная защита.',
    'hero.scene2Sub': 'При скачке давления или падении скорая и родные получают сигнал мгновенно.',
    'hero.scene3Eyebrow': '5 Велаятов · Ашхабад · Аркадаг',
    'hero.scene3Title': 'Семья всегда под защитой.',
    'hero.scene3Sub': 'Умные часы, смартфон и клиники в единой системе экстренной помощи.',
    'hero.ctaRegister': 'Регистрация',
    'hero.ctaRegions': 'Сеть регионов',
    'hero.pillarsHeading': 'Экстренная помощь за секунды, всегда рядом.',
    'portal.overview': 'Обзор здоровья',
    'portal.pharmacyAi': 'AI Аптека и Клиники',
    'portal.wards': 'Опека и Alada Watch',
    'portal.appointments': 'Запись к врачу',
    'portal.bloodDonation': 'Донорство крови',
    'portal.sosButton': 'Скорая SOS',
    'portal.logout': 'Выйти',
    'portal.services': 'Сервисы',
    'auth.loginTitle': 'Вход в систему ALADA',
    'auth.loginSub': 'Войдите для доступа к медицинской карте, опеке пожилых и онлайн-консультациям.',
    'auth.loginButton': 'Войти',
    'auth.backHome': 'На главную',
    'auth.staffCrm': 'Вход для персонала',
    'controls.cursorOn': 'Курсор: Вкл',
    'controls.cursorOff': 'Курсор: Выкл',
    'controls.lightMode': 'Светлая тема',
    'controls.darkMode': 'Тёмная тема',
  },
  en: {
    'nav.home': 'Home',
    'nav.system': 'System',
    'nav.emergency': 'Emergency',
    'nav.regions': '5 Regions',
    'nav.mobileWatch': 'Mobile & Watch',
    'nav.stats': 'Statistics',
    'nav.login': 'Sign In',
    'nav.register': 'Register',
    'nav.myPortal': 'My Portal',
    'hero.scene1Eyebrow': '24/7 Digital Emergency Platform',
    'hero.scene1Title': 'Every second counts.',
    'hero.scene1Sub': 'The nearest emergency brigade dispatches with a single tap.',
    'hero.scene2Eyebrow': 'Alada Watch Auto-SOS',
    'hero.scene2Title': 'Autonomous emergency protection.',
    'hero.scene2Sub': 'On blood pressure spikes or falls, dispatch and family are alerted automatically.',
    'hero.scene3Eyebrow': '5 Velayats · Ashgabat · Arkadag',
    'hero.scene3Title': 'Your family, always protected.',
    'hero.scene3Sub': 'Smartwatch, mobile app, and hospitals connected in one unified emergency network.',
    'hero.ctaRegister': 'Create Medical Profile',
    'hero.ctaRegions': 'Regional Network',
    'hero.pillarsHeading': 'Emergency response in seconds, always with you.',
    'portal.overview': 'Health Overview',
    'portal.pharmacyAi': 'AI Pharmacy & Hospitals',
    'portal.wards': 'Family Care & Watch',
    'portal.appointments': 'Book Appointment',
    'portal.bloodDonation': 'Blood Donation',
    'portal.sosButton': 'Emergency SOS',
    'portal.logout': 'Sign Out',
    'portal.services': 'Services',
    'auth.loginTitle': 'Sign in to ALADA',
    'auth.loginSub': 'Enter your credentials to access your medical profile and family monitoring.',
    'auth.loginButton': 'Sign In',
    'auth.backHome': 'Home',
    'auth.staffCrm': 'Staff Portal',
    'controls.cursorOn': 'Cursor: On',
    'controls.cursorOff': 'Cursor: Off',
    'controls.lightMode': 'Light mode',
    'controls.darkMode': 'Dark mode',
  },
};

interface UiPreferencesContextValue {
  theme: UiTheme;
  setTheme: (theme: UiTheme) => void;
  toggleTheme: () => void;
  cursorEnabled: boolean;
  setCursorEnabled: (enabled: boolean) => void;
  toggleCursor: () => void;
  lang: UiLang;
  setLang: (lang: UiLang) => void;
  t: (key: UiTranslationKey) => string;
}

const UiPreferencesContext = createContext<UiPreferencesContextValue | null>(null);

const THEME_KEY = 'alada_ui_theme';
const CURSOR_KEY = 'alada_cursor_enabled';
const LANG_KEY = 'alada_ui_lang';

const ORIGINAL_TEXT = new WeakMap<Text, string>();
const LAST_APPLIED = new WeakMap<Text, string>();
const ORIGINAL_ATTRS = new WeakMap<Element, { placeholder?: string; title?: string }>();
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA']);

function applyOfflineDomTranslation(lang: UiLang, scope: Node = document.body) {
  if (!scope) return;

  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const parent = textNode.parentElement;
    if (
      parent &&
      !SKIP_TAGS.has(parent.tagName) &&
      !parent.closest('[data-no-translate="true"]')
    ) {
      const value = textNode.nodeValue ?? '';
      if (value.trim().length > 0) {
        const last = LAST_APPLIED.get(textNode);
        if (!ORIGINAL_TEXT.has(textNode) || (last !== undefined && value !== last)) {
          ORIGINAL_TEXT.set(textNode, value);
        }
        const original = ORIGINAL_TEXT.get(textNode) ?? value;
        const next = lang === 'tk' ? original : translateOfflineText(original, lang);
        if (textNode.nodeValue !== next) {
          textNode.nodeValue = next;
        }
        LAST_APPLIED.set(textNode, next);
      }
    }
    current = walker.nextNode();
  }

  if (scope instanceof Element) {
    const elements = scope.querySelectorAll<HTMLElement>('[placeholder], [title]');
    elements.forEach((el) => {
      if (el.closest('[data-no-translate="true"]')) return;
      let saved = ORIGINAL_ATTRS.get(el);
      if (!saved) {
        saved = {
          placeholder: el.getAttribute('placeholder') ?? undefined,
          title: el.getAttribute('title') ?? undefined,
        };
        ORIGINAL_ATTRS.set(el, saved);
      }
      if (saved.placeholder !== undefined) {
        const nextPh = lang === 'tk' ? saved.placeholder : translateOfflineText(saved.placeholder, lang);
        if (el.getAttribute('placeholder') !== nextPh) {
          el.setAttribute('placeholder', nextPh);
        }
      }
      if (saved.title !== undefined) {
        const nextTitle = lang === 'tk' ? saved.title : translateOfflineText(saved.title, lang);
        if (el.getAttribute('title') !== nextTitle) {
          el.setAttribute('title', nextTitle);
        }
      }
    });
  }
}

export function UiPreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<UiTheme>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [cursorEnabled, setCursorEnabledState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(CURSOR_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [lang, setLangState] = useState<UiLang>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_KEY);
      if (saved === 'ru' || saved === 'en' || saved === 'tk') return saved;
      return 'tk';
    } catch {
      return 'tk';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    // Prevent browser online auto-translate widgets; all translations are 100% offline
    document.documentElement.setAttribute('translate', 'no');
    document.documentElement.classList.add('notranslate');

    let rafId = 0;
    let isApplying = false;
    const pendingNodes = new Set<Node>();

    const flush = () => {
      if (isApplying) return;
      isApplying = true;
      try {
        if (pendingNodes.size === 0) {
          applyOfflineDomTranslation(lang, document.body);
        } else {
          pendingNodes.forEach((node) => {
            if (node.isConnected) {
              applyOfflineDomTranslation(lang, node);
            }
          });
          pendingNodes.clear();
        }
      } finally {
        isApplying = false;
      }
    };

    flush();

    const observer = new MutationObserver((records) => {
      if (isApplying || lang === 'tk') return;
      for (const rec of records) {
        if (rec.type === 'characterData' && rec.target.parentElement) {
          pendingNodes.add(rec.target.parentElement);
        } else if (rec.type === 'childList') {
          rec.addedNodes.forEach((n) => {
            if (n.nodeType === Node.ELEMENT_NODE) pendingNodes.add(n);
            else if (n.parentElement) pendingNodes.add(n.parentElement);
          });
        }
      }
      if (pendingNodes.size === 0) return;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(flush);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [lang]);

  const setTheme = useCallback((next: UiTheme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: UiTheme = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setCursorEnabled = useCallback((next: boolean) => {
    setCursorEnabledState(next);
    try {
      window.localStorage.setItem(CURSOR_KEY, String(next));
    } catch {
      // ignore
    }
  }, []);

  const toggleCursor = useCallback(() => {
    setCursorEnabledState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CURSOR_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setLang = useCallback((next: UiLang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (key: UiTranslationKey) => DICTIONARY[lang][key] ?? DICTIONARY.tk[key],
    [lang],
  );

  const value = useMemo<UiPreferencesContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      cursorEnabled,
      setCursorEnabled,
      toggleCursor,
      lang,
      setLang,
      t,
    }),
    [theme, setTheme, toggleTheme, cursorEnabled, setCursorEnabled, toggleCursor, lang, setLang, t],
  );

  return <UiPreferencesContext.Provider value={value}>{children}</UiPreferencesContext.Provider>;
}

export function useUiPreferences(): UiPreferencesContextValue {
  const ctx = useContext(UiPreferencesContext);
  if (!ctx) {
    throw new Error('useUiPreferences must be used within UiPreferencesProvider');
  }
  return ctx;
}

const LANG_OPTIONS: ReadonlyArray<{ code: UiLang; short: string; native: string }> = [
  { code: 'tk', short: 'TK', native: 'Türkmençe' },
  { code: 'ru', short: 'RU', native: 'Русский' },
  { code: 'en', short: 'EN', native: 'English' },
];

/** Compact Liquid Glass toolbar pill: language globe dropdown + Light/Dark toggle + GlowCursor ON/OFF. */
export function UiQuickControls({
  compact = false,
  forceCloseLang = false,
}: {
  compact?: boolean;
  forceCloseLang?: boolean;
}) {
  const { theme, toggleTheme, cursorEnabled, toggleCursor, lang, setLang, t } = useUiPreferences();
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (forceCloseLang) setLangMenuOpen(false);
  }, [forceCloseLang]);

  const handleToggleLangMenu = () => {
    if (!langMenuOpen && menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      // Open upward when positioned near the bottom of the screen so it never clips off-screen
      setOpenUpward(rect.bottom + 155 > window.innerHeight);
    }
    setLangMenuOpen((v) => !v);
  };

  useEffect(() => {
    if (!langMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [langMenuOpen]);

  return (
    <div
      data-no-translate="true"
      className="inline-flex items-center gap-0.5 rounded-full border border-white/25 bg-white/[0.12] px-1 py-0.5 shadow-[0_8px_28px_rgba(2,6,23,0.28),inset_0_1px_0_rgba(255,255,255,0.38)] backdrop-blur-2xl"
    >
      {/* Compact Globe + Active Language Dropdown */}
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={handleToggleLangMenu}
          aria-haspopup="menu"
          aria-expanded={langMenuOpen}
          aria-label={`Dil saýlamak (${lang.toUpperCase()})`}
          title={`Dil: ${lang.toUpperCase()}`}
          className="inline-flex h-7 items-center gap-1 rounded-full px-2 font-display text-[10.5px] font-extrabold text-ink-primary uppercase transition hover:bg-white/15"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
            <ellipse cx="12" cy="12" rx="4" ry="9" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3.5 9H20.5M3.5 15H20.5" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          <span>{lang}</span>
        </button>

        {langMenuOpen ? (
          <div
            role="menu"
            aria-label="Dil saýlaýjy"
            className={`alada-cinema-dark absolute right-0 z-50 w-36 overflow-hidden rounded-2xl border border-white/25 bg-slate-950/82 p-1 text-white shadow-[0_18px_45px_rgba(2,6,23,0.55),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-2xl ${
              openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                role="menuitemradio"
                aria-checked={lang === opt.code}
                onClick={() => {
                  setLang(opt.code);
                  setLangMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  lang === opt.code
                    ? 'bg-sky-500 text-white'
                    : 'text-slate-100 hover:bg-white/14'
                }`}
              >
                <span>{opt.native}</span>
                <span className="font-display text-[10px] font-extrabold opacity-80">
                  {opt.short}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Tactile Recessed Light / Dark Capsule Switch (Sun-Dots <-> Moon-Waves) */}
      <button
        type="button"
        role="switch"
        aria-checked={theme === 'dark'}
        data-mode={theme}
        onClick={toggleTheme}
        title={theme === 'dark' ? t('controls.lightMode') : t('controls.darkMode')}
        aria-label={theme === 'dark' ? t('controls.lightMode') : t('controls.darkMode')}
        className="alada-theme-switch"
      >
        <span aria-hidden="true" className="alada-theme-switch__thumb" />

        {/* Left Slot: Dotted-Ray Sun Icon */}
        <span aria-hidden="true" className="alada-theme-switch__slot alada-theme-switch__slot--sun">
          <span className="alada-theme-switch__sun-halo inline-flex size-5 items-center justify-center rounded-full transition-colors">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="4.1" fill="currentColor" />
              <circle cx="12" cy="4.4" r="1.2" fill="currentColor" />
              <circle cx="17.37" cy="6.63" r="1.2" fill="currentColor" />
              <circle cx="19.6" cy="12" r="1.2" fill="currentColor" />
              <circle cx="17.37" cy="17.37" r="1.2" fill="currentColor" />
              <circle cx="12" cy="19.6" r="1.2" fill="currentColor" />
              <circle cx="6.63" cy="17.37" r="1.2" fill="currentColor" />
              <circle cx="4.4" cy="12" r="1.2" fill="currentColor" />
              <circle cx="6.63" cy="6.63" r="1.2" fill="currentColor" />
            </svg>
          </span>
        </span>

        {/* Right Slot: Crescent Moon Rising Over Double Ocean Waves */}
        <span aria-hidden="true" className="alada-theme-switch__slot alada-theme-switch__slot--moon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d="M16.4 11.2A4.5 4.5 0 0 1 11.1 5.1a4.65 4.65 0 1 0 5.9 6.35c-.2-.07-.4-.16-.6-.25Z"
              fill="currentColor"
            />
            <path
              d="M5.2 15.6c1.35-1.15 2.7-1.15 4.05 0s2.7 1.15 4.05 0 2.7-1.15 4.05 0"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M6.4 18.6c1.2-.95 2.4-.95 3.6 0s2.4.95 3.6 0 2.4-.95 3.6 0"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </button>

      {/* GlowCursor ON/OFF Icon */}
      <button
        type="button"
        onClick={toggleCursor}
        title={cursorEnabled ? t('controls.cursorOn') : t('controls.cursorOff')}
        aria-label={cursorEnabled ? t('controls.cursorOn') : t('controls.cursorOff')}
        aria-pressed={cursorEnabled}
        className={`inline-flex h-8 items-center justify-center gap-1 rounded-full px-2 text-[10px] font-bold transition ${
          cursorEnabled
            ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-400/35'
            : 'text-ink-muted hover:bg-white/10 hover:text-ink-primary'
        }`}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 3L19 12L12.2 13.8L9.5 20.5L5 3Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </svg>
        {!compact ? <span className="hidden xl:inline">{cursorEnabled ? 'ON' : 'OFF'}</span> : null}
      </button>
    </div>
  );
}

/**
 * Right-edge collapsible Liquid Glass dock.
 * Tucks cleanly to the right viewport edge; slides out smoothly on hover and auto-closes on mouse leave.
 */
export function RightEdgeQuickDock() {
  const [expanded, setExpanded] = useState(false);
  const dockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const onOutside = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [expanded]);

  return (
    <div
      ref={dockRef}
      data-no-translate="true"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      className={`fixed top-1/2 right-0 z-40 -translate-y-1/2 transition-transform duration-300 ease-out ${
        expanded
          ? 'translate-x-0 pr-2'
          : 'translate-x-[calc(100%-46px)] sm:translate-x-[calc(100%-34px)]'
      }`}
    >
      <div className="alada-cinema-dark flex items-center gap-1 rounded-l-full border border-r-0 border-white/25 bg-slate-950/72 py-1 pr-2 pl-2 text-white shadow-[0_12px_36px_rgba(2,6,23,0.42),inset_0_1px_0_rgba(255,255,255,0.3)] backdrop-blur-2xl">
        {/* Compact edge grip indicator (44px touch target on mobile) */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label="Dil we Tema sazlamalary"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sky-300 transition active:scale-95 hover:bg-white/15 sm:size-7"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d={expanded ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'}
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <UiQuickControls compact forceCloseLang={!expanded} />
      </div>
    </div>
  );
}
