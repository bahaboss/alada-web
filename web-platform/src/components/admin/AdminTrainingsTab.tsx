import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { apiClient } from '../../lib/api-client';
import { StatusPill } from '../ui/StatusPill';

interface AdminTrainingItem {
  id: string;
  titleTk: string;
  categoryTk: string;
  summaryTk: string;
  steps: string[];
  mediaType: 'IMAGE' | 'VIDEO' | 'YOUTUBE';
  mediaUrl: string | null;
  durationLabel: string;
  isPublished: boolean;
}

export function AdminTrainingsTab() {
  const [trainings, setTrainings] = useState<AdminTrainingItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    titleTk: '',
    categoryTk: 'Ilkinji kömek',
    summaryTk: '',
    stepsText: '1-nji ädim...\n2-nji ädim...\n3-nji ädim...',
    mediaType: 'VIDEO' as 'IMAGE' | 'VIDEO' | 'YOUTUBE',
    mediaUrl: '',
    durationLabel: '2 min',
  });

  const load = useCallback(() => {
    apiClient
      .get<{ trainings: AdminTrainingItem[] }>('/alada-core-admin/cms/trainings')
      .then((res) => setTrainings(res.trainings))
      .catch((err) => setError(err instanceof Error ? err.message : 'Treningler ýüklenmedi'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Faýl okalmady'));
        reader.readAsDataURL(file);
      });
      const res = await apiClient.post<{ mediaUrl: string; mediaType: 'IMAGE' | 'VIDEO' }>(
        '/alada-core-admin/cms/upload-media',
        { fileName: file.name, dataUrl },
      );
      setForm((f) => ({ ...f, mediaUrl: res.mediaUrl, mediaType: res.mediaType }));
      setNotice(`Media üstünlikli ýüklendi: ${res.mediaUrl}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media ýüklenmedi');
    } finally {
      setUploading(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const steps = form.stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await apiClient.post('/alada-core-admin/cms/trainings', {
        titleTk: form.titleTk,
        categoryTk: form.categoryTk,
        summaryTk: form.summaryTk,
        steps,
        mediaType: form.mediaType,
        mediaUrl: form.mediaUrl.trim() || null,
        durationLabel: form.durationLabel,
        isPublished: true,
      });
      setForm({
        titleTk: '',
        categoryTk: 'Ilkinji kömek',
        summaryTk: '',
        stepsText: '',
        mediaType: 'VIDEO',
        mediaUrl: '',
        durationLabel: '2 min',
      });
      setNotice('Täze ilkinji kömek treningi çap edildi!');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Trening döredilmedi');
    }
  };

  const handleToggle = async (item: AdminTrainingItem) => {
    await apiClient.patch(`/alada-core-admin/cms/trainings/${item.id}`, {
      isPublished: !item.isPublished,
    });
    load();
  };

  const handleDelete = async (id: string) => {
    await apiClient.delete(`/alada-core-admin/cms/trainings/${id}`);
    setNotice('Trening pozuldy.');
    load();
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

      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-3xl border border-white/10 bg-white/5 p-5 text-xs lg:col-span-5"
        >
          <h3 className="font-display text-sm font-extrabold text-white">
            Täze Trening Goşmak (Wideo / Surat / YouTube)
          </h3>

          <div>
            <label className="block font-bold text-slate-300">Treningiň ady</label>
            <input
              required
              value={form.titleTk}
              onChange={(e) => setForm((f) => ({ ...f, titleTk: e.target.value }))}
              placeholder="Meselem: Ýürek massažy (CPR)"
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-bold text-slate-300">Bölüm</label>
              <input
                value={form.categoryTk}
                onChange={(e) => setForm((f) => ({ ...f, categoryTk: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">Dowamlylygy</label>
              <input
                value={form.durationLabel}
                onChange={(e) => setForm((f) => ({ ...f, durationLabel: e.target.value }))}
                placeholder="2 min"
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-300">Gysgaça düşündiriş</label>
            <textarea
              rows={2}
              required
              value={form.summaryTk}
              onChange={(e) => setForm((f) => ({ ...f, summaryTk: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300">
              Ädimme-ädim görkezme (her setirde 1 ädim)
            </label>
            <textarea
              rows={4}
              required
              value={form.stepsText}
              onChange={(e) => setForm((f) => ({ ...f, stepsText: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300">
              Wideo (MP4/WEBM) ýa-da Surat (PNG/JPG) ýükle
            </label>
            <input
              type="file"
              accept="video/mp4,video/webm,image/png,image/jpeg,image/webp"
              onChange={handleFileUpload}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-slate-200"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-bold text-slate-300">Media görnüşi</label>
              <select
                value={form.mediaType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    mediaType: e.target.value as 'IMAGE' | 'VIDEO' | 'YOUTUBE',
                  }))
                }
                className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
              >
                <option value="VIDEO">Ýüklenen Wideo (MP4)</option>
                <option value="YOUTUBE">YouTube Salgy</option>
                <option value="IMAGE">Surat</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-300">Ýa-da YouTube / Media URL</label>
              <input
                value={form.mediaUrl}
                onChange={(e) => setForm((f) => ({ ...f, mediaUrl: e.target.value }))}
                placeholder="https://youtu.be/..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="rounded-full bg-alada-emerald px-5 py-2.5 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-60"
          >
            {uploading ? 'Media ýüklenýär...' : 'Treningi Çap Et'}
          </button>
        </form>

        {/* Existing Trainings List */}
        <div className="space-y-3 rounded-3xl border border-white/10 bg-white/5 p-5 lg:col-span-7">
          <h3 className="font-display text-sm font-extrabold text-white">
            Treningler Sanawy ({trainings.length})
          </h3>
          <div className="space-y-2.5">
            {trainings.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs"
              >
                <div className="max-w-md space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusPill tone={t.isPublished ? 'vital' : 'amber'}>
                      {t.isPublished ? 'Açyk' : 'Gizlenen'}
                    </StatusPill>
                    <span className="text-[10px] text-sky-300">
                      {t.categoryTk} · {t.mediaType}
                    </span>
                  </div>
                  <p className="font-bold text-white">{t.titleTk}</p>
                  <p className="text-slate-400">{t.summaryTk}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleToggle(t)}
                    className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-200"
                  >
                    {t.isPublished ? 'Gizle' : 'Görkez'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(t.id)}
                    className="rounded-full border border-rose-400/40 px-3 py-1 text-[11px] font-bold text-rose-300"
                  >
                    Poz
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
