import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { apiClient } from '../../lib/api-client';
import { StatusPill } from '../ui/StatusPill';

interface PageCmsConfig {
  path: string;
  titleTk: string;
  subtitleTk: string;
  enabled: boolean;
}

interface SiteSettingsData {
  siteTitleTk: string;
  taglineTk: string;
  heroTitleTk: string;
  heroSubtitleTk: string;
  heroBannerUrl: string | null;
  contactPhone: string;
  contactEmail: string;
  emergencyHotline: string;
  pages: PageCmsConfig[];
}

interface NewsPost {
  id: string;
  titleTk: string;
  summaryTk: string;
  contentTk: string;
  categoryTk: string;
  imageUrl: string | null;
  isPublished: boolean;
  createdAt: string;
}

export function AdminSiteCmsTab() {
  const [settings, setSettings] = useState<SiteSettingsData | null>(null);
  const [news, setNews] = useState<NewsPost[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [newPost, setNewPost] = useState({
    titleTk: '',
    summaryTk: '',
    contentTk: '',
    categoryTk: 'Täzelik',
    imageUrl: '',
    isPublished: true,
  });

  const loadAll = useCallback(() => {
    Promise.all([
      apiClient
        .get<{ settings: SiteSettingsData }>('/alada-core-admin/cms/settings')
        .then((res) => setSettings(res.settings)),
      apiClient
        .get<{ posts: NewsPost[] }>('/alada-core-admin/cms/news')
        .then((res) => setNews(res.posts)),
    ]).catch((err) => setError(err instanceof Error ? err.message : 'CMS maglumaty ýüklenmedi'));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const uploadImageFile = async (
    file: File,
    onDone: (imageUrl: string) => void,
  ) => {
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Faýl okalmady'));
        reader.readAsDataURL(file);
      });
      const res = await apiClient.post<{ imageUrl: string }>('/alada-core-admin/cms/upload-image', {
        fileName: file.name,
        dataUrl,
      });
      onDone(res.imageUrl);
      setNotice(`Surat üstünlikli ýüklendi: ${res.imageUrl}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Surat ýüklenmedi');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.put<{ settings: SiteSettingsData }>(
        '/alada-core-admin/cms/settings',
        settings,
      );
      setSettings(res.settings);
      setNotice('Saýtyň ähli sahypa we umumy sazlamalary ýatda saklandy!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sazlamalar ýatda saklanmady');
    }
  };

  const handleCreateNews = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiClient.post('/alada-core-admin/cms/news', {
        ...newPost,
        imageUrl: newPost.imageUrl || null,
      });
      setNewPost({
        titleTk: '',
        summaryTk: '',
        contentTk: '',
        categoryTk: 'Täzelik',
        imageUrl: '',
        isPublished: true,
      });
      setNotice('Täzelik üstünlikli çap edildi!');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Täzelik goşulmady');
    }
  };

  const handleToggleNews = async (post: NewsPost) => {
    await apiClient.patch(`/alada-core-admin/cms/news/${post.id}`, {
      isPublished: !post.isPublished,
    });
    loadAll();
  };

  const handleDeleteNews = async (id: string) => {
    await apiClient.delete(`/alada-core-admin/cms/news/${id}`);
    setNotice('Täzelik pozuldy.');
    loadAll();
  };

  const onBannerFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;
    void uploadImageFile(file, (url) => setSettings({ ...settings, heroBannerUrl: url }));
  };

  const onNewsFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void uploadImageFile(file, (url) => setNewPost((p) => ({ ...p, imageUrl: url })));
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

      {/* Full Website Settings & Pages CMS */}
      {settings ? (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-4 rounded-3xl border border-white/10 bg-white/5 p-5 text-xs"
        >
          <h3 className="font-display text-sm font-extrabold text-white">
            Doly Saýt Sazlamalary we Ähli Sahypalary Dolandyrmak
          </h3>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="block font-bold text-slate-300">Saýtyň ady</label>
              <input
                value={settings.siteTitleTk}
                onChange={(e) => setSettings({ ...settings, siteTitleTk: e.target.value })}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">Şygar (Tagline)</label>
              <input
                value={settings.taglineTk}
                onChange={(e) => setSettings({ ...settings, taglineTk: e.target.value })}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">Baş ekran sözbaşysy (Hero)</label>
              <input
                value={settings.heroTitleTk}
                onChange={(e) => setSettings({ ...settings, heroTitleTk: e.target.value })}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">Baş ekran banner suraty ýükle</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={onBannerFileChange}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-slate-200"
              />
              {settings.heroBannerUrl ? (
                <p className="mt-1 text-[10px] text-emerald-300">Ýüklenen: {settings.heroBannerUrl}</p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-bold text-slate-300">Habarlaşmak telefony</label>
              <input
                value={settings.contactPhone}
                onChange={(e) => setSettings({ ...settings, contactPhone: e.target.value })}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">E-poçta</label>
              <input
                value={settings.contactEmail}
                onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300">Gyssagly gulluk belgisi</label>
              <input
                value={settings.emergencyHotline}
                onChange={(e) => setSettings({ ...settings, emergencyHotline: e.target.value })}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
              />
            </div>
          </div>

          {/* All Website Pages Manager */}
          <div className="space-y-2 pt-2">
            <p className="font-display text-xs font-bold text-sky-300 uppercase">
              Saýtyň Ähli Sahypalary ({settings.pages.length})
            </p>
            <div className="grid gap-2.5 md:grid-cols-2">
              {settings.pages.map((page, idx) => (
                <div
                  key={page.path}
                  className="rounded-2xl border border-white/10 bg-black/30 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-sky-300">{page.path}</span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                      <input
                        type="checkbox"
                        checked={page.enabled}
                        onChange={(e) => {
                          const next = [...settings.pages];
                          next[idx] = { ...page, enabled: e.target.checked };
                          setSettings({ ...settings, pages: next });
                        }}
                      />
                      <span className={page.enabled ? 'text-emerald-300' : 'text-slate-400'}>
                        {page.enabled ? 'Görkezilýär' : 'Gizlenen'}
                      </span>
                    </label>
                  </div>
                  <input
                    value={page.titleTk}
                    onChange={(e) => {
                      const next = [...settings.pages];
                      next[idx] = { ...page, titleTk: e.target.value };
                      setSettings({ ...settings, pages: next });
                    }}
                    className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-white"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="rounded-full bg-alada-blue px-5 py-2.5 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-60"
          >
            Saýt Sazlamalaryny Ýatda Sakla
          </button>
        </form>
      ) : null}

      {/* Upload Images & Publish News/Updates */}
      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleCreateNews}
          className="space-y-3 rounded-3xl border border-white/10 bg-white/5 p-5 text-xs lg:col-span-5"
        >
          <h3 className="font-display text-sm font-extrabold text-white">
            Surat we Täzelik Ýüklemek
          </h3>
          <div>
            <label className="block font-bold text-slate-300">Sözbaşy</label>
            <input
              required
              value={newPost.titleTk}
              onChange={(e) => setNewPost((p) => ({ ...p, titleTk: e.target.value }))}
              placeholder="Meselem: Täze 24/7 AI Dermanhana hyzmaty işe başlady"
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-300">Bölüm (Kategoriýa)</label>
            <input
              value={newPost.categoryTk}
              onChange={(e) => setNewPost((p) => ({ ...p, categoryTk: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-300">Gysgaça beýany</label>
            <input
              required
              value={newPost.summaryTk}
              onChange={(e) => setNewPost((p) => ({ ...p, summaryTk: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-300">Doly tekst</label>
            <textarea
              rows={3}
              required
              value={newPost.contentTk}
              onChange={(e) => setNewPost((p) => ({ ...p, contentTk: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-300">Surat ýükle (PNG/JPG/WEBP)</label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={onNewsFileChange}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-slate-200"
            />
            {newPost.imageUrl ? (
              <p className="mt-1 text-[10px] text-emerald-300">Ýüklenen: {newPost.imageUrl}</p>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={uploading}
            className="rounded-full bg-alada-emerald px-5 py-2.5 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-60"
          >
            {uploading ? 'Surat ýüklenýär...' : 'Täzeligi Çap Et'}
          </button>
        </form>

        <div className="space-y-3 rounded-3xl border border-white/10 bg-white/5 p-5 lg:col-span-7">
          <h3 className="font-display text-sm font-extrabold text-white">
            Çap Edilen Täzelikler ({news.length})
          </h3>
          {news.length === 0 ? (
            <p className="text-xs text-slate-400">Häzirlikçe täzelik ýok.</p>
          ) : (
            <div className="space-y-2.5">
              {news.map((post) => (
                <div
                  key={post.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs"
                >
                  <div className="max-w-md space-y-1">
                    <div className="flex items-center gap-2">
                      <StatusPill tone={post.isPublished ? 'vital' : 'amber'}>
                        {post.isPublished ? 'Çap edildi' : 'Garalama'}
                      </StatusPill>
                      <span className="text-[10px] text-sky-300">{post.categoryTk}</span>
                    </div>
                    <p className="font-bold text-white">{post.titleTk}</p>
                    <p className="text-slate-400">{post.summaryTk}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleNews(post)}
                      className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-200"
                    >
                      {post.isPublished ? 'Gizle' : 'Çap et'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteNews(post.id)}
                      className="rounded-full border border-rose-400/40 px-3 py-1 text-[11px] font-bold text-rose-300"
                    >
                      Poz
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
