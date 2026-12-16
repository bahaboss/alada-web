import { MEDICAL_DISCLAIMER } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { decryptApiKey } from '../utils/crypto-vault.js';

export const DEFAULT_SYSTEM_PROMPT_TK = `Sen ALADA ulgamynyň AI Dermanhana we Dermanlyk Ösümlikler maslahatçysy.
Düzgünler:
1. Jogaplaryňy diňe Türkmen dilinde (dogry latyn harplary: ä, ö, ü, ý, ň, ž, ş, ç) ýaz.
2. Diňe berlen çeşme böleklerine ("Türkmenistanyň dermanlyk ösümlikleri" kitaplary we ýüklenen lukmançylyk resminamalary) esaslan. Çeşmede ýok maglumaty toslama.
3. Kliniki diagnoz goýma we reseptli derman ýazma; diňe ilkinji kömek, agyryny ýeňilleşdiriji we öňüni alyjy (profilaktiki) umumy maslahat ber.
4. Näsagyň allergiýalaryny we dowamly kesellerini hökman göz öňünde tut; garşy görkezme bar bolsa açyk duýdur.
5. Her ösümlik maslahatynda çeşme kitabyny we tomyny görkez.`;

export interface StarterHerbEntry {
  plantNameTk: string;
  plantNameLatin: string;
  volume: string;
  pageRef: string;
  symptomsTags: string;
  contraindications: string;
  content: string;
}

/**
 * Curated starter Turkmen medicinal plant knowledge entries based on
 * "Türkmenistanyň dermanlyk ösümlikleri" so RAG works immediately out-of-the-box,
 * while Admins can also upload full .pdf/.txt/.md volumes to expand the corpus.
 */
export const STARTER_TURKMEN_HERBS: readonly StarterHerbEntry[] = [
  {
    plantNameTk: 'Buýan köki (Süýji buýan)',
    plantNameLatin: 'Glycyrrhiza glabra L.',
    volume: 'I tom',
    pageRef: 'I tom, Buýan bölümi',
    symptomsTags: 'üsgülewük, bokurdak, sowuklama, dem alyş, aşgazan, immunitet, gyzgyn',
    contraindications: 'Ýokary gan basyşy (gipertoniýa), böwrek ýetmezçiligi we göwrelilikde lukmansyz ulanmak bolmaýar.',
    content:
      'Buýan köki ýokary dem alyş ýollarynyň sowuklamasynda gakylyk çykaryjy, bokurdagy ýumşadyjy we aşgazan nemli bardasyny goraýjy tebigy serişde hökmünde bellidir. 1 nahar çemçesi owradylan kök 1 bulgur gaýnag suwda 15 minut buglanyp, süzülip ýyly halda içilýär.',
  },
  {
    plantNameTk: 'Çopantelpek (Dermanlyk çopantelpek)',
    plantNameLatin: 'Matricaria recutita L.',
    volume: 'I tom',
    pageRef: 'I tom, Çopantelpek bölümi',
    symptomsTags: 'baş agyry, uky, aşgazan, bokurdak, sowuklama, stres, iç geçme, agyry kesiji',
    contraindications: 'Çylşyrymly güllüler (Asteraceae) maşgalasyna allergiýa bar bolsa seresap bolmaly.',
    content:
      'Çopantelpek güli ýumşak köşeşdiriji, sowuklama garşy, aşgazan spazmlaryny aýryjy we bokurdak çaýkamak üçin giňden ulanylýar. 1 çaý çemçesi gury gül 200 ml gaýnag suwda 10 minut demlenýär.',
  },
  {
    plantNameTk: 'Narpyz (Dermanlyk narpyz)',
    plantNameLatin: 'Mentha piperita L.',
    volume: 'I tom',
    pageRef: 'I tom, Narpyz bölümi',
    symptomsTags: 'baş agyry, ýürek bulanma, aşgazan, gan basyşy, stres, rahatlandyryjy, agyry kesiji',
    contraindications: 'Pes gan basyşy (gipotoniýa) we aşgazan turşulygy ýokary (reflüks) näsaglarda seresaplyk talap edilýär.',
    content:
      'Narpyz ýapragy baş agyryny ýeňilleşdirmäge, ýürek bulanmany we aşgazan gysylmasyny azaltmaga, şeýle hem nerw ulgamyny köşeşdirmäge kömek edýär. Ýyly narpyz çaýy dynç alyş we öňüni alyş üçin peýdalydyr.',
  },
  {
    plantNameTk: 'Itburun miwesi',
    plantNameLatin: 'Rosa canina L.',
    volume: 'II tom',
    pageRef: 'II tom, Itburun bölümi',
    symptomsTags: 'immunitet, dümew, sowuklama, gyzgyn, ýadawlyk, witamin C, profilaktika',
    contraindications: 'Tromboflebit we aşgazan başy (ýarasy) ýiti döwründe köp mukdarda içmek maslahat berilmeýär.',
    content:
      'Itburun miwesi C witaminine we antioksidantlara örän baýdyr. Möwsümleýin sowuklamanyň öňüni almak, bedeniň gorag güýjüni berkitmek we ýadawlygy aýyrmak üçin termosda 1 nahar çemçesi miwe 2 bulgur gyzgyn suwda demlenip içilýär.',
  },
  {
    plantNameTk: 'Ýandak (Dewe ýandagy)',
    plantNameLatin: 'Alhagi persarum Boiss.',
    volume: 'I tom',
    pageRef: 'I tom, Ýandak bölümi',
    symptomsTags: 'aşgazan, iç geçme, bokurdak, sowuklama, böwrek, ýara, antiseptik',
    contraindications: 'Böwrek daşlarynyň ýiti hereketinde lukman maslahaty hökmanydyr.',
    content:
      'Ýandak otunyň demlemesi iç geçmede, aşgazan-içege bozulmalarynda we bokurdak sowuklamasynda ýumşak antiseptiki we büzüşdiriji täsir berýär.',
  },
  {
    plantNameTk: 'Üzärlik',
    plantNameLatin: 'Peganum harmala L.',
    volume: 'I tom',
    pageRef: 'I tom, Üzärlik bölümi',
    symptomsTags: 'howa arassalamak, sowuklama, dümew, öňüni alyş, bogun agyry, daşky ulanyş',
    contraindications: 'Içine kabul etmek GÜNÄLI/HOWPLY bolup biler (alkaloidler sebäpli); diňe otag howasyny tütedip arassalamak ýa-da lukman gözegçiliginde daşky ulanyş üçin maslahat berilýär.',
    content:
      'Üzärlik halk lukmançylygynda otag howasyny arassalamak we möwsümleýin ýokançlaryň öňüni almak üçin tütedilip ulanylýar. Içine içmek özbaşdak gadagandyr.',
  },
  {
    plantNameTk: 'Nar gabygy',
    plantNameLatin: 'Punica granatum L.',
    volume: 'II tom',
    pageRef: 'II tom, Nar bölümi',
    symptomsTags: 'iç geçme, aşgazan, iýmit, bokurdak, agyz boşlugy',
    contraindications: 'Gyzgynly gaýnatmany kadadan artyk dozada içmek bolmaýar; dowamly iç gatamada ulanylmaýar.',
    content:
      'Gury nar gabygynyň ýeňil demlemesi iç geçmede we bokurdak çaýkamakda tebigy büzüşdiriji we mikroblara garşy serişde hökmünde ulanylýar.',
  },
  {
    plantNameTk: 'Dag çäýi (Kekik / Çäýçöp)',
    plantNameLatin: 'Thymus transcaspicus Klok.',
    volume: 'III tom',
    pageRef: 'III tom, Dag çäýi bölümi',
    symptomsTags: 'üsgülewük, bronhit, sowuklama, baş agyry, ýadawlyk, dem alyş',
    contraindications: 'Galkan şekilli mäziň (tiroid) we ýürek ritminiň agyr bozulmalarynda lukman bilen maslahatlaşmaly.',
    content:
      'Türkmenistanyň daglyk ýerlerinde ösýän dag çäýi (kekik) üsgülewügi ýumşatmak, dem alyş ýollaryny açmak we umumy gujur-gaýraty dikeltmek üçin hoşboý çaý hökmünde içilýär.',
  },
  {
    plantNameTk: 'Atgulak (Ýolýaprak / Podorožnik)',
    plantNameLatin: 'Plantago major L.',
    volume: 'II tom',
    pageRef: 'II tom, Atgulak bölümi',
    symptomsTags: 'ýara, kesik, deri, üsgülewük, aşgazan, ilkinji kömek',
    contraindications: 'Gan goýulmasy (ýokary koagulýasiýa) we ýokary aşgazan turşulygynda seresap bolmaly.',
    content:
      'Atgulak ýapragy kiçi ýüzleý kesikleri we ýaralary tiz bitirmäge, şeýle hem gury üsgülewükde bokurdagy ýumşatmaga kömek edýär.',
  },
  {
    plantNameTk: 'Böwürslen ýapragy we miwesi',
    plantNameLatin: 'Rubus caesius L.',
    volume: 'III tom',
    pageRef: 'III tom, Böwürslen bölümi',
    symptomsTags: 'gyzgyn, sowuklama, gan basyşy, ýürek, profilaktika, uky',
    contraindications: 'Böwrek daşy keseli we böwürslene allergiýa bar bolsa ulanylmaly däl.',
    content:
      'Böwürslen ýapragynyň çaýy gyzgynly sowuklamada terlediji, bedeni arassalaýjy we ýürek-damar ulgamyny goldaýjy öňüni alyş içgisi hökmünde peýdalydyr.',
  },
  {
    plantNameTk: 'Kişmiş we Üzüm şiresi',
    plantNameLatin: 'Vitis vinifera L.',
    volume: 'IV tom',
    pageRef: 'IV tom, Üzüm bölümi',
    symptomsTags: 'ýürek, kaliý, ýadawlyk, gan basyşy, fiziki işjeňlik, dikeldiş',
    contraindications: 'Süýji keseli (diabet) we semizlikde mukdary berk çäklendirilmeli.',
    content:
      'Üzüm we gara kişmiş kaliý mineralyna baý bolup, fiziki işjeňlikden soň ýürek myşsasyny goldamak we güýç toplamak üçin tebigy iýmit goşundysydyr.',
  },
  {
    plantNameTk: 'Sarymsak',
    plantNameLatin: 'Allium sativum L.',
    volume: 'II tom',
    pageRef: 'II tom, Sarymsak bölümi',
    symptomsTags: 'dümew, sowuklama, gan basyşy, holesterin, immunitet, profilaktika',
    contraindications: 'Aşgazan ýarasy, gastrit we gan suwuklandyryjy derman kabul edýänlerde seresaplyk gerek.',
    content:
      'Sarymsak fitonsidlere baý bolup, möwsümleýin ýokançlaryň öňüni almaga we damarlaryň çeýeligini goldamaga kömek edýär.',
  },
  {
    plantNameTk: 'Kädi tohumy we şiresi',
    plantNameLatin: 'Cucurbita pepo L.',
    volume: 'IV tom',
    pageRef: 'IV tom, Kädi bölümi',
    symptomsTags: 'iýmit siňdiriş, bagyr, uky, magniý, ýürek, profilaktika',
    contraindications: 'Kädi önümlerine şahsy allergiýa ýagdaýynda ulanylmaýar.',
    content:
      'Kädi tohumy sink we magniý elementlerine baý bolup, ýürek ritmini goldamaga, uky hilini gowulandyrmaga we iýmit siňdiriş ulgamynyň kadaly işlemegine ýardam berýär.',
  },
  {
    plantNameTk: 'Aloýe (Sabur)',
    plantNameLatin: 'Aloe arborescens Mill.',
    volume: 'V tom',
    pageRef: 'V tom, Aloýe bölümi',
    symptomsTags: 'ýanyk, ýara, deri, kesik, ilkinji kömek, immunitet',
    contraindications: 'Göwrelilikde we ýiti içki gan akmalarda içine kabul etmek gadagan.',
    content:
      'Aloýe ýapragynyň arassa şiresi ýeňil deri gyzarmalarynda, ýüzleý ýanyklarda we kesiklerde derini köşeşdiriji we dikeldiji daşky serişde hökmünde ulanylýar.',
  },
  {
    plantNameTk: 'Çigildem we Bagrygara (Melisa / Limon oty)',
    plantNameLatin: 'Melissa officinalis L.',
    volume: 'III tom',
    pageRef: 'III tom, Limon oty bölümi',
    symptomsTags: 'stres, uky, ýürek urşy, gan basyşy, baş agyry, rahatlandyryjy',
    contraindications: 'Pes gan basyşy (gipotoniýa) bolan adamlarda gaty goýy demleme içmek maslahat berilmeýär.',
    content:
      'Limon oty (melisa) ýürek urşunyň stresden tizleşmeginde, uky bozulmalarynda we gün ahyrynda nerw dartgynlylygyny aýyrmakda ýumşak ösümlik çaýy hökmünde ulanylýar.',
  },
];

/** Ensures the default AI config row exists and starter herbal book is seeded if empty. */
export async function ensureAiVaultDefaults(adminId?: string | null): Promise<void> {
  await prisma.aiAgentConfig.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      provider: 'GEMINI',
      modelName: 'gemini-3.5-flash-lite',
      systemPromptTk: DEFAULT_SYSTEM_PROMPT_TK,
      temperature: 0.2,
      isActive: true,
      updatedByAdminId: adminId ?? null,
    },
    update: {},
  });
}

/** Seeds the 15-plant starter corpus from "Türkmenistanyň dermanlyk ösümlikleri". */
export async function seedStarterHerbalBook(adminId?: string | null): Promise<{
  documentId: string;
  chunkCount: number;
  alreadyExists: boolean;
}> {
  const existing = await prisma.knowledgeDocument.findFirst({
    where: { fileName: 'turkmenistanyn-dermanlyk-osumlikleri-starter.json' },
    select: { id: true, chunkCount: true },
  });
  if (existing) {
    return { documentId: existing.id, chunkCount: existing.chunkCount, alreadyExists: true };
  }

  const doc = await prisma.knowledgeDocument.create({
    data: {
      title: 'Türkmenistanyň dermanlyk ösümlikleri (Başlangyç toplum, I–V tomlar)',
      sourceBook: 'Türkmenistanyň dermanlyk ösümlikleri',
      volume: 'I–V tomlar (Saýlanan)',
      fileName: 'turkmenistanyn-dermanlyk-osumlikleri-starter.json',
      mimeType: 'application/json',
      status: 'READY',
      chunkCount: STARTER_TURKMEN_HERBS.length,
      rawContent: JSON.stringify(STARTER_TURKMEN_HERBS),
      uploadedByAdminId: adminId ?? null,
      chunks: {
        create: STARTER_TURKMEN_HERBS.map((h, idx) => ({
          chunkIndex: idx,
          plantNameTk: h.plantNameTk,
          plantNameLatin: h.plantNameLatin,
          symptomsTags: h.symptomsTags,
          contraindications: h.contraindications,
          pageRef: h.pageRef,
          content: h.content,
        })),
      },
    },
    select: { id: true, chunkCount: true },
  });

  return { documentId: doc.id, chunkCount: doc.chunkCount, alreadyExists: false };
}

/** Splits raw uploaded text (book chapters / paragraphs) into searchable chunks. */
export function splitDocumentIntoChunks(rawText: string, maxChars = 750): Array<{
  chunkIndex: number;
  plantNameTk: string | null;
  symptomsTags: string;
  content: string;
}> {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Try structured JSON array first
  if (normalized.startsWith('[')) {
    try {
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && typeof item.content === 'string')
          .map((item, idx) => ({
            chunkIndex: idx,
            plantNameTk: typeof item.plantNameTk === 'string' ? item.plantNameTk : null,
            symptomsTags: typeof item.symptomsTags === 'string' ? item.symptomsTags : '',
            content: item.content.trim(),
          }));
      }
    } catch {
      // Fall through to plain text chunking
    }
  }

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: Array<{
    chunkIndex: number;
    plantNameTk: string | null;
    symptomsTags: string;
    content: string;
  }> = [];

  let buffer = '';
  const flush = () => {
    const text = buffer.trim();
    if (!text) return;
    const firstLine = text.split('\n')[0].trim();
    const plantNameTk = firstLine.length <= 70 ? firstLine.replace(/^#+\s*/, '') : null;
    chunks.push({
      chunkIndex: chunks.length,
      plantNameTk,
      symptomsTags: text.toLowerCase().slice(0, 220),
      content: text,
    });
    buffer = '';
  };

  for (const para of paragraphs) {
    if (buffer.length + para.length + 2 > maxChars && buffer.length > 0) {
      flush();
    }
    buffer = buffer ? `${buffer}\n\n${para}` : para;
  }
  flush();

  return chunks;
}

export interface HerbalMatchItem {
  chunkId: string;
  plantNameTk: string;
  plantNameLatin: string | null;
  sourceBook: string;
  volume: string | null;
  pageRef: string | null;
  content: string;
  contraindications: string | null;
  score: number;
}

function tokenizeQuery(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/** Searches all READY KnowledgeChunks for the best matching medicinal plant passages. */
export async function searchHerbalKnowledge(query: string, limit = 4): Promise<HerbalMatchItem[]> {
  const docCount = await prisma.knowledgeDocument.count({ where: { status: 'READY' } });
  if (docCount === 0) {
    await seedStarterHerbalBook();
  }

  const chunks = await prisma.knowledgeChunk.findMany({
    where: { document: { status: 'READY' } },
    include: {
      document: { select: { sourceBook: true, volume: true, title: true } },
    },
    take: 400,
  });

  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return [];

  const scored = chunks
    .map((c) => {
      const hayTags = `${c.plantNameTk ?? ''} ${c.plantNameLatin ?? ''} ${c.symptomsTags}`.toLowerCase();
      const hayBody = c.content.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hayTags.includes(tok)) score += 4;
        if (hayBody.includes(tok)) score += 2;
      }
      return {
        chunkId: c.id,
        plantNameTk: c.plantNameTk ?? c.document.title,
        plantNameLatin: c.plantNameLatin,
        sourceBook: c.document.sourceBook,
        volume: c.document.volume,
        pageRef: c.pageRef,
        content: c.content,
        contraindications: c.contraindications,
        score,
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}

/** Calls the Admin-configured LLM provider (Gemini / OpenAI / Custom) with strict RAG grounding. */
export async function generateGroundedAiReply(params: {
  symptoms: string;
  matches: HerbalMatchItem[];
  patientContextTk: string;
}): Promise<{ aiMode: 'LLM_RAG' | 'LOCAL_RAG'; summaryTk: string }> {
  const config = await prisma.aiAgentConfig.findUnique({ where: { id: 'default' } });
  const envGeminiKey = process.env.GEMINI_API_KEY?.trim() || null;
  const vaultApiKey = config?.isActive ? decryptApiKey(config) : null;
  const apiKey = vaultApiKey || envGeminiKey;
  const provider = vaultApiKey && config ? config.provider : 'GEMINI';
  const modelName =
    (vaultApiKey && config?.modelName) || process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const systemPromptTk = config?.systemPromptTk || DEFAULT_SYSTEM_PROMPT_TK;
  const temperature = config?.temperature ?? 0.25;

  const contextBlock =
    params.matches.length > 0
      ? params.matches
          .map(
            (m, i) =>
              `[Çeşme ${i + 1}: ${m.sourceBook}${m.volume ? `, ${m.volume}` : ''}${m.pageRef ? ` (${m.pageRef})` : ''}]\nÖsümlik: ${m.plantNameTk}${m.plantNameLatin ? ` (${m.plantNameLatin})` : ''}\nMaglumat: ${m.content}\nGarşy görkezmeler: ${m.contraindications ?? 'Görkezilmedik'}`,
          )
          .join('\n\n')
      : 'Ýüklenen kitap bazasynda göni gabat gelýän ösümlik tapylmady.';

  const userPrompt = `Ulanyjynyň alamatlary / soragy: "${params.symptoms}"
Näsag barada howpsuzlyk maglumaty: ${params.patientContextTk}

Ýüklenen kitap çeşmeleri:
${contextBlock}

Ýokardaky çeşmelere esaslanyp, türkmen dilinde gysga, takyk, peýdaly we howpsuz (3-5 sözlem) öňüni alyjy / ilkinji kömek maslahatyny ýaz. Çeşme kitabynyň adyny we tomyny agza. Kliniki diagnoz goýma.`;

  if (apiKey) {
    try {
      if (provider === 'GEMINI') {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPromptTk }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature, maxOutputTokens: 450 },
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (resp.ok) {
          const json = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) return { aiMode: 'LLM_RAG', summaryTk: text };
        }
      } else {
        const base = (config?.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
        const resp = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: modelName,
            temperature,
            max_tokens: 450,
            messages: [
              { role: 'system', content: systemPromptTk },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (resp.ok) {
          const json = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = json.choices?.[0]?.message?.content?.trim();
          if (text) return { aiMode: 'LLM_RAG', summaryTk: text };
        }
      }
    } catch {
      // Seamless fallback to LOCAL_RAG when offline or API key unreachable
    }
  }

  // Deterministic Local Grounded RAG summary (zero hallucination, works 100% offline)
  if (params.matches.length === 0) {
    return {
      aiMode: 'LOCAL_RAG',
      summaryTk: `Ýüklenen "Türkmenistanyň dermanlyk ösümlikleri" bazasynda bu alamatlar boýunça göni gabat gelýän ösümlik tapylmady. Ilkinji kömek ädimlerini berjaý ediň we nobatçy lukman bilen maslahatlaşyň. ${MEDICAL_DISCLAIMER}`,
    };
  }

  const top = params.matches[0];
  const second = params.matches[1];
  const summaryTk =
    `"${top.sourceBook}" (${top.pageRef ?? top.volume ?? 'Kitap çeşmesi'}) maglumatyna görä, ` +
    `${top.plantNameTk} bu ýagdaýda öňüni alyjy we ýeňilleşdiriji goldaw berip biler: ${top.content}` +
    (second ? ` Şeýle hem ${second.plantNameTk} (${second.pageRef ?? second.volume ?? ''}) peýdaly bolup biler.` : '') +
    (top.contraindications ? ` Seresaplyk: ${top.contraindications}` : '');

  return { aiMode: 'LOCAL_RAG', summaryTk };
}
