import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { BentoCard } from '../ui/BentoCard';
import { apiClient } from '../../lib/api-client';

interface AiConfigState {
  provider: 'GEMINI' | 'OPENAI' | 'CUSTOM_OPENAI_COMPATIBLE';
  modelName: string;
  baseUrl: string | null;
  hasApiKey: boolean;
  keyMask: string | null;
  systemPromptTk: string;
  temperature: number;
  isActive: boolean;
}

interface KnowledgeDocItem {
  id: string;
  title: string;
  sourceBook: string;
  volume: string | null;
  fileName: string;
  status: string;
  chunkCount: number;
  createdAt: string;
}

interface TestResult {
  aiMode: 'LLM_RAG' | 'LOCAL_RAG';
  summaryTk: string;
  matchedSources: Array<{
    plantNameTk: string;
    sourceBook: string;
    volume: string | null;
    pageRef: string | null;
  }>;
}

export function AdminAiVaultTab({
  onNotice,
  onError,
}: {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [config, setConfig] = useState<AiConfigState | null>(null);
  const [stats, setStats] = useState({ documentsCount: 0, chunksCount: 0 });
  const [docs, setDocs] = useState<KnowledgeDocItem[]>([]);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Upload document state
  const [docTitle, setDocTitle] = useState('');
  const [sourceBook, setSourceBook] = useState('Türkmenistanyň dermanlyk ösümlikleri');
  const [volume, setVolume] = useState('I tom');
  const [fileName, setFileName] = useState('kitap-bolumi.txt');
  const [docContent, setDocContent] = useState('');
  const [uploading, setUploading] = useState(false);

  // Sandbox test state
  const [testQuery, setTestQuery] = useState('Üsgülewük we bokurdak agyry üçin haýsy ösümlik peýdaly?');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  const loadVault = useCallback(async () => {
    try {
      const [cfgRes, docsRes] = await Promise.all([
        apiClient.get<{ config: AiConfigState; knowledgeStats: { documentsCount: number; chunksCount: number } }>(
          '/api/alada-core-admin/ai/config',
        ),
        apiClient.get<{ documents: KnowledgeDocItem[] }>('/api/alada-core-admin/ai/documents'),
      ]);
      setConfig(cfgRes.config);
      setStats(cfgRes.knowledgeStats);
      setDocs(docsRes.documents);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'AI Vault maglumatlary ýüklenmedi');
    }
  }, [onError]);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    try {
      const res = await apiClient.put<{ config: AiConfigState }>('/api/alada-core-admin/ai/config', {
        provider: config.provider,
        modelName: config.modelName,
        baseUrl: config.baseUrl ?? '',
        systemPromptTk: config.systemPromptTk,
        temperature: config.temperature,
        isActive: config.isActive,
        ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
      });
      setConfig(res.config);
      setApiKeyInput('');
      onNotice('AI Agent sazlamasy we şifrlenen API açary (AES-256-GCM) üstünlikli ýatda saklandy.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Sazlamany ýatda saklap bolmady');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!docTitle.trim()) {
      setDocTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    const text = await file.text();
    setDocContent(text);
  };

  const handleUploadDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || docContent.trim().length < 20) {
      onError('Resminama adyny we azyndan 20 nyşan tekst mazmunyny giriziň.');
      return;
    }
    setUploading(true);
    try {
      await apiClient.post('/api/alada-core-admin/ai/documents', {
        title: docTitle.trim(),
        sourceBook: sourceBook.trim(),
        volume: volume.trim() || null,
        fileName: fileName.trim() || 'kitap.txt',
        content: docContent.trim(),
      });
      setDocTitle('');
      setDocContent('');
      onNotice('Kitap / resminama üstünlikli ýüklendi we RAG bazasyna öwredildi.');
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Dokument ýüklenmedi');
    } finally {
      setUploading(false);
    }
  };

  const handleSeedStarter = async () => {
    try {
      const res = await apiClient.post<{ chunkCount: number; alreadyExists: boolean }>(
        '/api/alada-core-admin/ai/seed-herbal-books',
      );
      onNotice(
        res.alreadyExists
          ? `Başlangyç dermanlyk ösümlikler toplumy eýýäm bar (${res.chunkCount} ösümlik).`
          : `Türkmenistanyň dermanlyk ösümlikleri başlangyç bazasy ýüklendi (${res.chunkCount} ösümlik).`,
      );
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Başlangyç bazany ýükläp bolmady');
    }
  };

  const handleReindex = async (id: string) => {
    try {
      await apiClient.post(`/api/alada-core-admin/ai/documents/${id}/reindex`);
      onNotice('Dokument gaýtadan böleklenip öwredildi (Re-index).');
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Re-index ýalňyşlygy');
    }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      await apiClient.delete(`/api/alada-core-admin/ai/documents/${id}`);
      onNotice('Dokument bilim bazasyndan aýryldy.');
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Öçürip bolmady');
    }
  };

  const handleSandboxTest = async () => {
    setTesting(true);
    try {
      const res = await apiClient.post<TestResult>('/api/alada-core-admin/ai/test', {
        query: testQuery,
      });
      setTestResult(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'AI synag ýalňyşlygy');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Encrypted API Vault + Sandbox Tester */}
      <div className="grid gap-6 lg:grid-cols-2">
        <BentoCard variant="command" padding="md">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-white">
                Howpsuz AI Agent API Vault (AES-256-GCM)
              </h2>
              <p className="text-xs text-slate-400">
                API açary şifrlenip saklanýar, frontend-e hiç haçan açyk görkezilmeýär.
              </p>
            </div>
            <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
              {config?.hasApiKey ? `Açar: ${config.keyMask}` : 'Ýerli RAG (Oflaýn)'}
            </span>
          </div>

          {config && (
            <form onSubmit={handleSaveConfig} className="space-y-3 text-xs">
              {/* 1-Click Free AI Provider Presets */}
              <div className="space-y-1.5 rounded-2xl border border-sky-400/20 bg-sky-500/10 p-3">
                <p className="text-[11px] font-bold text-sky-300">
                  Mugt AI API Üpjün Ediji Saýlawlary (1 basyşda doldur):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      {
                        label: 'Gemini 2.5 Flash (Mugt)',
                        provider: 'GEMINI' as const,
                        modelName: 'gemini-2.5-flash',
                        baseUrl: '',
                      },
                      {
                        label: 'Groq Llama 3.3 (Mugt & Çalt)',
                        provider: 'CUSTOM_OPENAI_COMPATIBLE' as const,
                        modelName: 'llama-3.3-70b-versatile',
                        baseUrl: 'https://api.groq.com/openai/v1',
                      },
                      {
                        label: 'OpenRouter Free',
                        provider: 'CUSTOM_OPENAI_COMPATIBLE' as const,
                        modelName: 'meta-llama/llama-3.3-70b-instruct:free',
                        baseUrl: 'https://openrouter.ai/api/v1',
                      },
                      {
                        label: 'Lokal ALADA Engine (Açarsyz)',
                        provider: 'GEMINI' as const,
                        modelName: 'gemini-2.5-flash',
                        baseUrl: '',
                      },
                    ]
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          provider: preset.provider,
                          modelName: preset.modelName,
                          baseUrl: preset.baseUrl || null,
                        })
                      }
                      className="rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10.5px] font-bold text-slate-100 transition hover:border-sky-400 hover:bg-sky-500/30"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block font-semibold text-slate-300">AI Provider</span>
                  <select
                    value={config.provider}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        provider: e.target.value as AiConfigState['provider'],
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="GEMINI">Google Gemini API</option>
                    <option value="OPENAI">OpenAI API</option>
                    <option value="CUSTOM_OPENAI_COMPATIBLE">Custom / Local (Ollama/vLLM)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block font-semibold text-slate-300">Model ady</span>
                  <input
                    value={config.modelName}
                    onChange={(e) => setConfig({ ...config, modelName: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
                    placeholder="gemini-2.5-flash"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block font-semibold text-slate-300">
                  Täze API Açary (üýtgetmek üçin giriziň)
                </span>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="AIza... ýa-da sk-..."
                  className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
                />
              </label>

              {config.provider === 'CUSTOM_OPENAI_COMPATIBLE' && (
                <label className="block">
                  <span className="mb-1 block font-semibold text-slate-300">Custom Base URL</span>
                  <input
                    value={config.baseUrl ?? ''}
                    onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })}
                    placeholder="http://localhost:11434/v1"
                    className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
                  />
                </label>
              )}

              <label className="block">
                <span className="mb-1 block font-semibold text-slate-300">
                  System Prompt (Lukmançylyk howpsuzlyk düzgünleri)
                </span>
                <textarea
                  rows={4}
                  value={config.systemPromptTk}
                  onChange={(e) => setConfig({ ...config, systemPromptTk: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
                />
              </label>

              <button
                type="submit"
                disabled={savingConfig}
                className="w-full rounded-xl bg-alada-blue px-4 py-2.5 font-bold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {savingConfig ? 'Şifrlenip saklanýar...' : 'API Vault sazlamasyny ýatda sakla'}
              </button>
            </form>
          )}
        </BentoCard>

        {/* Sandbox Test & Stats */}
        <BentoCard variant="command" padding="md">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-white">
                AI Bilim Bazasy we Synag (Sandbox)
              </h2>
              <p className="text-xs text-slate-400">
                Ýüklenen resminamalar: {stats.documentsCount} · Indekslenen bölekler: {stats.chunksCount}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSeedStarter}
              className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              15 Ösümlik Bazasyny Ýükle
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <textarea
              rows={2}
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
              placeholder="Synag soragyny ýazyň..."
            />
            <button
              type="button"
              onClick={handleSandboxTest}
              disabled={testing}
              className="w-full rounded-xl border border-sky-400/40 bg-sky-500/20 px-4 py-2.5 font-bold text-sky-200 hover:bg-sky-500/30"
            >
              {testing ? 'Barlanýar...' : 'AI Maslahatçyny synap gör'}
            </button>

            {testResult && (
              <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/90 p-3">
                <span className="inline-block rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                  Režim: {testResult.aiMode}
                </span>
                <p className="leading-relaxed text-slate-200">{testResult.summaryTk}</p>
                {testResult.matchedSources.length > 0 && (
                  <div className="border-t border-white/10 pt-2 text-[11px] text-slate-400">
                    <p className="font-bold text-slate-300">Tapylan çeşmeler:</p>
                    {testResult.matchedSources.map((s, i) => (
                      <p key={i}>
                        • {s.plantNameTk} ({s.sourceBook}
                        {s.pageRef ? `, ${s.pageRef}` : ''})
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </BentoCard>
      </div>

      {/* Row 2: Document Upload & Data Training Table */}
      <BentoCard variant="command" padding="md">
        <h2 className="mb-1 text-base font-extrabold text-white">
          Kitap we Dokument Ýükleme (Data Training / RAG)
        </h2>
        <p className="mb-4 text-xs text-slate-400">
          "Türkmenistanyň dermanlyk ösümlikleri" kitaplarynyň `.txt`, `.md`, `.json` faýllaryny ýa-da tekstini ýükläň, ulgam awtomatiki böleklere bölüp öwreder.
        </p>

        <form onSubmit={handleUploadDoc} className="mb-6 space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Resminama ady (meselem: I tom, Dag ösümlikleri)"
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
            <input
              value={sourceBook}
              onChange={(e) => setSourceBook(e.target.value)}
              placeholder="Çeşme kitaby"
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
            <input
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
              placeholder="Tomy (I tom, II tom...)"
              className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".txt,.md,.json,.csv"
              onChange={handleFilePick}
              className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-sky-500/20 file:px-3 file:py-1.5 file:font-bold file:text-sky-200"
            />
            <span className="text-slate-400">Faýl: {fileName}</span>
          </div>

          <textarea
            rows={4}
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            placeholder="Kitap tekstini şu ýere goýuň ýa-da ýokardan faýl saýlaň..."
            className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-white"
          />

          <button
            type="submit"
            disabled={uploading}
            className="rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {uploading ? 'Indekslenýär...' : 'Dokumenti ýükle we AI öwret'}
          </button>
        </form>

        {/* Uploaded Knowledge Documents List */}
        <div className="space-y-2">
          {docs.length === 0 ? (
            <p className="text-xs text-slate-400">
              Entek dokument ýüklenmedik. "15 Ösümlik Bazasyny Ýükle" düwmesine basyň ýa-da täze kitap ýükläň.
            </p>
          ) : (
            docs.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-bold text-white">{d.title}</p>
                  <p className="text-slate-400">
                    {d.sourceBook} {d.volume ? `· ${d.volume}` : ''} · {d.chunkCount} bölek · Status: {d.status}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleReindex(d.id)}
                    className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 font-bold text-sky-200 hover:bg-sky-500/25"
                  >
                    Täzeden öwret
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteDoc(d.id)}
                    className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-500/25"
                  >
                    Poz
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </BentoCard>
    </div>
  );
}
