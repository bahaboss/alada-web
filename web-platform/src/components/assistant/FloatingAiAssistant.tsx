import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useUiPreferences } from '../../context/UiPreferencesContext';
import { apiClient } from '../../lib/api-client';
import { CloseCrossIcon } from '../icons/AladaIcons';

type AssistantLang = 'tk' | 'ru' | 'en';

interface AssistantToolCard {
  tool: string;
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: 'vital' | 'medical' | 'amber' | 'emergency';
  items: Array<{ label: string; value: string; phone?: string | null; link?: string }>;
  actionLink?: { label: string; to: string };
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolCards?: AssistantToolCard[];
}

const LANG_META: Record<
  AssistantLang,
  {
    short: string;
    speechCode: string;
    placeholder: string;
    welcome: string;
    title: string;
    quickPrompts: string[];
  }
> = {
  tk: {
    short: 'TK',
    speechCode: 'tr-TR',
    placeholder: 'Sesli ýa-da hat bilen soraň...',
    welcome:
      'Salam! Men Doktor Merdan. Dermanlaryň düzümi we peredozirowkasy, ýakyn 24/7 dermanhanalar, ilkinji kömek treningleri ýa-da priwiwkaňyz barada sorap bilersiňiz!',
    title: 'Doktor Merdan',
    quickPrompts: [
      'Parasetamol düzümi we peredozirowka',
      'Iň ýakyn dermanhana nirede?',
      'Ýürek massažy treningi',
      'Dermanhana aç',
    ],
  },
  ru: {
    short: 'RU',
    speechCode: 'ru-RU',
    placeholder: 'Спросите голосом или текстом...',
    welcome:
      'Здравствуйте! Я Доктор Мердан. Спросите о лекарствах и дозировках, ближайших аптеках 24/7, тренингах первой помощи или откройте нужный раздел.',
    title: 'Doktor Merdan',
    quickPrompts: [
      'Парацетамол дозировка',
      'Ближайшая аптека 24/7',
      'Тренинг первой помощи',
      'Открой аптеку',
    ],
  },
  en: {
    short: 'EN',
    speechCode: 'en-US',
    placeholder: 'Ask by voice or text...',
    welcome:
      'Hello! I am Doctor Merdan. Ask me about medicines & overdose safety, nearest 24/7 pharmacies, first-aid trainings, or say "Open pharmacy".',
    title: 'Doktor Merdan',
    quickPrompts: [
      'Paracetamol dosage & overdose',
      'Nearest 24/7 pharmacy',
      'First aid training',
      'Open pharmacy',
    ],
  },
};

export function FloatingAiAssistant() {
  const navigate = useNavigate();
  const { lang } = useUiPreferences();
  const [open, setOpen] = useState(false);
  const voiceOutput = true;
  const [listening, setListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasVideoAvatar, setHasVideoAvatar] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'welcome', role: 'assistant', text: LANG_META.tk.welcome },
  ]);

  // Draggable offset from bottom-right corner (clamped safely within viewport)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const handleAvatarPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: dragOffset.x,
      origY: dragOffset.y,
    };
  };

  const handleAvatarPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      st.moved = true;
    }
    if (!st.moved) return;
    const maxLeft = -(window.innerWidth - 84);
    const maxUp = -(window.innerHeight - 96);
    const nextX = Math.min(0, Math.max(maxLeft, st.origX + dx));
    const nextY = Math.min(0, Math.max(maxUp, st.origY + dy));
    setDragOffset({ x: nextX, y: nextY });
  };

  const handleAvatarPointerUp = () => {
    const wasMoved = dragStateRef.current.moved;
    dragStateRef.current.dragging = false;
    dragStateRef.current.moved = false;
    if (!wasMoved) {
      setOpen((v) => !v);
    }
  };

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const speakText = (text: string, targetLang: AssistantLang) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LANG_META[targetLang].speechCode;
    utter.rate = 1.0;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await apiClient.post<{
        reply: string;
        lang: AssistantLang;
        toolCards?: AssistantToolCard[];
        navigateTo?: string | null;
      }>('/assistant/chat', {
        message: trimmed,
        lang,
        history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      });
      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        toolCards: res.toolCards,
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (voiceOutput) {
        speakText(res.reply, lang);
      }
      if (res.navigateTo) {
        navigate(res.navigateTo);
      }
    } catch {
      const errMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        text:
          lang === 'ru'
            ? 'Не удалось связаться с сервером. Проверьте подключение.'
            : lang === 'en'
              ? 'Could not reach the server. Please check connection.'
              : 'Serwer bilen baglanyşyp bolmady. Gaýtadan synanyşyň.',
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleToggleMic = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setInput(
        lang === 'ru'
          ? 'Голосовой ввод не поддерживается в этом браузере'
          : lang === 'en'
            ? 'Voice input is not supported in this browser'
            : 'Bu brauzer sesli girişi goldamaýar',
      );
      return;
    }

    const recognition = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onstart: () => void;
      onend: () => void;
      onerror: () => void;
      onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      start: () => void;
    };

    recognition.lang = LANG_META[lang].speechCode;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript.trim()) {
        void sendMessage(transcript);
      }
    };
    recognition.start();
  };

  const isActivePulse = isSpeaking || listening || sending;
  const { pathname } = useLocation();
  const hasBottomDock = pathname.includes('/pharmacy-ai') || pathname === '/dermanhana';

  return (
    <div
      data-no-translate="true"
      style={{ transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)` }}
      className={`fixed right-3 z-50 flex flex-col items-end sm:right-5 sm:bottom-5 ${
        hasBottomDock ? 'bottom-24' : 'bottom-4'
      }`}
    >
      {open ? (
        <div className="alada-cinema-dark fixed inset-x-2 bottom-2 z-50 flex h-[78dvh] max-h-[540px] flex-col overflow-hidden rounded-3xl border border-white/25 bg-slate-950/92 text-white shadow-[0_24px_64px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-2xl sm:static sm:mb-3 sm:h-[470px] sm:w-[385px]">
          {/* Header with 3D Smiling Doctor Portrait + Pulse Halo */}
          <div className="flex items-center justify-between border-b border-white/15 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="relative flex size-11 shrink-0 items-center justify-center">
                {isActivePulse ? (
                  <>
                    <span className="absolute inset-0 animate-ping rounded-full bg-sky-400/45" />
                    <span className="absolute -inset-1 animate-pulse rounded-full bg-emerald-400/25 blur-xs" />
                  </>
                ) : (
                  <span className="absolute -inset-0.5 rounded-full bg-sky-400/20 blur-xs" />
                )}
                {hasVideoAvatar ? (
                  <video
                    src="/images/alada-doctor-avatar.mp4"
                    poster="/images/alada-doctor-avatar.jpg"
                    autoPlay
                    loop
                    muted
                    playsInline
                    onError={() => setHasVideoAvatar(false)}
                    className="relative size-11 rounded-full border-2 border-sky-400/70 object-cover shadow-md"
                  />
                ) : (
                  <img
                    src="/images/alada-doctor-avatar.jpg"
                    alt="Doktor ALADA AI"
                    className="alada-avatar-float relative size-11 rounded-full border-2 border-sky-400/70 object-cover shadow-md"
                  />
                )}
                <span className="absolute right-0 bottom-0 size-2.5 rounded-full border border-slate-950 bg-emerald-400" />
              </div>

              <div>
                <p className="font-display text-sm font-extrabold text-white">
                  Doktor Merdan
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Ýap"
              className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:size-7"
            >
              <CloseCrossIcon size={16} />
            </button>
          </div>

          {/* Messages + Interactive Tool Cards */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-sky-500 text-white'
                      : 'border border-white/12 bg-white/10 text-slate-100'
                  }`}
                >
                  {m.text}
                </div>

                {/* Rich Agentic Tool Result Cards */}
                {m.toolCards && m.toolCards.length > 0 ? (
                  <div className="mt-2 w-full space-y-2">
                    {m.toolCards.map((card, idx) => (
                      <div
                        key={`${card.tool}-${idx}`}
                        className={`rounded-2xl border p-3 text-[11px] ${
                          card.tone === 'emergency'
                            ? 'border-rose-400/50 bg-rose-500/20'
                            : card.tone === 'vital'
                              ? 'border-emerald-400/40 bg-emerald-500/15'
                              : card.tone === 'amber'
                                ? 'border-amber-400/40 bg-amber-500/15'
                                : 'border-sky-400/40 bg-sky-500/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display font-extrabold text-white">{card.title}</p>
                          {card.badge ? (
                            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9.5px] font-bold text-white">
                              {card.badge}
                            </span>
                          ) : null}
                        </div>
                        {card.subtitle ? (
                          <p className="mt-0.5 text-[10px] text-slate-300">{card.subtitle}</p>
                        ) : null}

                        <div className="mt-2 space-y-1.5">
                          {card.items.map((it) => (
                            <div
                              key={`${it.label}-${it.value}`}
                              className="rounded-xl bg-black/25 px-2.5 py-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sky-200">{it.label}</span>
                                {it.phone ? (
                                  <a
                                    href={`tel:${it.phone.replace(/\s+/g, '')}`}
                                    className="rounded-full bg-emerald-500 px-2 py-0.5 text-[9.5px] font-extrabold text-white"
                                  >
                                    Jaň: {it.phone}
                                  </a>
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-slate-200">{it.value}</p>
                            </div>
                          ))}
                        </div>

                        {card.actionLink ? (
                          <Link
                            to={card.actionLink.to}
                            onClick={() => setOpen(false)}
                            className="mt-2 inline-flex rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold text-white hover:bg-white/25"
                          >
                            {card.actionLink.label} →
                          </Link>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {m.role === 'assistant' ? (
                  <button
                    type="button"
                    onClick={() => speakText(m.text, lang)}
                    className="mt-1 text-[10px] font-semibold text-sky-300 hover:underline"
                  >
                    Sesli diňle
                  </button>
                ) : null}
              </div>
            ))}
            {sending ? <p className="text-[11px] text-sky-300">Doktor ALADA AI gözleýär...</p> : null}
          </div>

          {/* Quick Free Tool Prompt Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-white/10 px-3 py-2">
            {LANG_META[lang].quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendMessage(prompt)}
                className="shrink-0 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:bg-sky-500/30"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input + Mic */}
          <form
            onSubmit={handleFormSubmit}
            className="flex items-center gap-1.5 border-t border-white/15 p-2.5"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label="Mikrofon"
              className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full border transition ${
                listening
                  ? 'animate-pulse border-rose-400 bg-rose-500 text-white'
                  : 'border-white/20 bg-white/10 text-sky-300 hover:bg-white/20'
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.9" />
                <path
                  d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'Diňlenýär...' : LANG_META[lang].placeholder}
              className="flex-1 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
            />

            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-full bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-sky-400 disabled:opacity-50"
            >
              →
            </button>
          </form>
        </div>
      ) : null}

      {/* Pure Circular Draggable 3D Doctor Avatar Launcher (Zero text, zero clutter) */}
      <button
        type="button"
        onPointerDown={handleAvatarPointerDown}
        onPointerMove={handleAvatarPointerMove}
        onPointerUp={handleAvatarPointerUp}
        aria-label="Doktor ALADA AI Kömekçisi"
        title="Doktor ALADA AI (Basyň ýa-da süýşüriň)"
        className="alada-cinema-dark group relative inline-flex size-14 touch-none items-center justify-center rounded-full border-2 border-sky-400/75 bg-slate-950/80 p-0.5 shadow-[0_14px_38px_rgba(2,6,23,0.55),0_0_24px_rgba(56,189,248,0.35)] backdrop-blur-xl transition-transform duration-200 hover:scale-105 active:scale-95"
      >
        <span
          className={`pointer-events-none absolute inset-0 rounded-full bg-sky-400/40 ${
            isActivePulse ? 'animate-ping' : 'animate-pulse'
          }`}
        />
        <span className="alada-avatar-sheen relative size-full overflow-hidden rounded-full">
          {hasVideoAvatar ? (
            <video
              src="/images/alada-doctor-avatar.mp4"
              poster="/images/alada-doctor-avatar.jpg"
              autoPlay
              loop
              muted
              playsInline
              onError={() => setHasVideoAvatar(false)}
              className="size-full rounded-full object-cover select-none"
            />
          ) : (
            <img
              src="/images/alada-doctor-avatar.jpg"
              alt="Doktor ALADA AI"
              draggable={false}
              className="alada-avatar-float size-full rounded-full object-cover select-none"
            />
          )}
        </span>
        <span className="absolute right-0.5 bottom-0.5 size-3 rounded-full border-2 border-slate-950 bg-emerald-400 shadow-[0_0_8px_#34d399]" />
      </button>
    </div>
  );
}
