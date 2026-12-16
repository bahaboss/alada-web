import { useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';
import { BentoCard } from '../../components/ui/BentoCard';
import { StatusPill } from '../../components/ui/StatusPill';
import { CheckVerifiedIcon, SosBeaconIcon } from '../../components/icons/AladaIcons';

interface TrainingItem {
  id: string;
  titleTk: string;
  categoryTk: string;
  summaryTk: string;
  steps: string[];
  mediaType: 'IMAGE' | 'VIDEO' | 'YOUTUBE';
  mediaUrl: string | null;
  durationLabel: string;
}

function toYoutubeEmbedUrl(url: string): string {
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : url;
}

/** Public First-Aid & Emergency Response Training Hub — 100% open without registration. */
export function TrainingsPage() {
  const [trainings, setTrainings] = useState<TrainingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');

  useEffect(() => {
    apiClient
      .get<{ trainings: TrainingItem[] }>('/public/trainings')
      .then((res) => setTrainings(res.trainings))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const categories = ['ALL', ...Array.from(new Set(trainings.map((t) => t.categoryTk)))];
  const visible =
    activeCategory === 'ALL'
      ? trainings
      : trainings.filter((t) => t.categoryTk === activeCategory);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pt-28 pb-16 sm:px-6">
      <div className="space-y-3 text-center">
        <div className="flex justify-center">
          <StatusPill tone="vital">Registrasiýasyz Açyk · Mugt Öwreniş</StatusPill>
        </div>
        <h1 className="font-display text-3xl font-extrabold text-ink-primary sm:text-4xl">
          Tiz Kömek we Ilkinji Kömek Treningleri
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-ink-secondary">
          Gyssagly ýagdaýda adamyň janyny halas etmek üçin gysga wideo/surat görkezilişleri we
          ädimme-ädim düşündirişler. Hasaba durmazdan islendik wagt öwrenip bilersiňiz.
        </p>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap justify-center gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
              activeCategory === cat
                ? 'border-alada-blue bg-alada-blue text-white'
                : 'border-slate-900/12 bg-surface text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {cat === 'ALL' ? 'Ähli treningler' : cat}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-center text-xs text-ink-muted">Treningler ýüklenýär...</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {visible.map((item) => (
            <BentoCard
              key={item.id}
              padding="md"
              eyebrow={`${item.categoryTk} · ${item.durationLabel}`}
              title={item.titleTk}
              subtitle={item.summaryTk}
              icon={<SosBeaconIcon size={20} />}
            >
              {/* Video / YouTube / Image Media Block */}
              {item.mediaUrl ? (
                <div className="mb-4 overflow-hidden rounded-2xl border border-slate-900/10 bg-black">
                  {item.mediaType === 'VIDEO' ? (
                    <video
                      src={item.mediaUrl}
                      controls
                      preload="metadata"
                      className="max-h-64 w-full object-contain"
                    />
                  ) : item.mediaType === 'YOUTUBE' ? (
                    <iframe
                      src={toYoutubeEmbedUrl(item.mediaUrl)}
                      title={item.titleTk}
                      className="aspect-video w-full"
                      allowFullScreen
                    />
                  ) : (
                    <img
                      src={item.mediaUrl}
                      alt={item.titleTk}
                      className="max-h-60 w-full object-cover"
                    />
                  )}
                </div>
              ) : null}

              {/* Step-by-step instructions */}
              <div className="space-y-2 rounded-2xl border border-slate-900/8 bg-canvas p-4">
                <p className="font-display text-[11px] font-extrabold text-alada-blue uppercase">
                  Ädimme-ädim görkezme:
                </p>
                <ol className="space-y-2 text-xs leading-relaxed text-ink-secondary">
                  {item.steps.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2">
                      <CheckVerifiedIcon size={15} tone="vital" className="mt-0.5 shrink-0" />
                      <span>
                        <strong className="text-ink-primary">{idx + 1}.</strong> {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </BentoCard>
          ))}
        </div>
      )}
    </div>
  );
}
