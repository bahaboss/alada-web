import { prisma } from '../lib/prisma.js';
import { decryptApiKey } from '../utils/crypto-vault.js';

export type BodyPartId =
  | 'HEAD'
  | 'THROAT'
  | 'CHEST'
  | 'STOMACH'
  | 'BACK'
  | 'JOINTS'
  | 'SKIN'
  | 'GENERAL';

export interface SymptomQuestionnaireInput {
  painLevel?: number;
  durationTk?: string;
  hasFever?: boolean;
  temperatureC?: number;
  isPregnant?: boolean;
  ageGroup?: 'CHILD' | 'ADULT' | 'ELDERLY';
  chronicConditions?: string;
  allergies?: string;
}

export interface DetailedMedicineInfo {
  nameTk: string;
  genericName: string;
  categoryTk: string;
  dosageAndRecipeTk: string;
  whoCanUseTk: string;
  whoCannotUseTk: string;
  overdoseWarningTk: string;
  compositionTk: string;
  requiresPrescription: boolean;
  stockKeywords: string[];
}

export interface PharmacyAiAgentOutput {
  aiMode: 'LIVE_LLM_AGENT' | 'CLINICAL_KNOWLEDGE_BASE';
  providerUsed: string;
  bodyPartLabelTk: string;
  clinicalSummaryTk: string;
  recommendedMedicines: DetailedMedicineInfo[];
  followUpQuestionsTk: string[];
}

export const BODY_PART_LABELS_TK: Record<BodyPartId, string> = {
  HEAD: 'Baş / Kelle we göz töweregi',
  THROAT: 'Bokurdak, burun we dem alyş ýollary',
  CHEST: 'Döş / Kükrek we ýürek töweregi',
  STOMACH: 'Aşgazan we garyn boşlugy',
  BACK: 'Arka, bil we oňurga',
  JOINTS: 'Bogunlar, myşsalar we el-aýak',
  SKIN: 'Deri, ýara, ýanyk we allergiýa',
  GENERAL: 'Umumy beden ýagdaýy / Gyzgyn',
};

interface CatalogEntry extends DetailedMedicineInfo {
  bodyParts: BodyPartId[];
  keywords: RegExp;
}

const TURKMEN_MEDICINE_CATALOG: readonly CatalogEntry[] = [
  {
    bodyParts: ['HEAD', 'THROAT', 'GENERAL', 'BACK', 'JOINTS'],
    keywords: /(baş|kelle|gyzgyn|sowuklama|dümew|agyry|bokurdak|üsgülewük)/i,
    nameTk: 'Parasetamol 500 mg (Gerdejik)',
    genericName: 'Paracetamol (Acetaminophen)',
    categoryTk: 'Gyzgyn düşüriji we agyry kesiji (Analgetik-antipiretik)',
    dosageAndRecipeTk:
      'Uly adamlar we 12 ýaşdan uly çagalar: 1 gerdejik (500 mg) nahardan soň köp suw bilen, her 6–8 sagatdan. Günde iň köp 4000 mg (8 gerdejik), özbaşdak kabul ediş möhleti 3–5 günden geçmeli däl. Reseptsiz (OTC), ýöne dowamly gyzgynda lukman barlagy hökmanydyr.',
    whoCanUseTk:
      'Uly adamlar, 12 ýaşdan uly ýetginjekler (çagalar üçin agramyna görä sirop 10–15 mg/kg), aşgazan ýarasy bolan näsaglar üçin Ibuprofene garanyňda has ýumşak saýlaw. Göwrelilikde diňe lukman maslahaty bilen gysga möhletde.',
    whoCannotUseTk:
      'Agyr bagyr ýetmezçiligi, ýiti gepatit, parasetamola allergiýa, dowamly alkogol ulanylyşy, 6 ýaşdan kiçi çagalara 500 mg gerdejik görnüşi gadagandyr.',
    overdoseWarningTk:
      'HOWP! Günde 4000 mg-dan köp kabul etmek bagryň agyr toksiki zeperlenmesine (gepatonekroz) getirip biler. Alamatlary: ýürek bulanma, gusma, sag gapyrga aşagynda agyry, deriniň saralmagy. Şübhe bolsa DERREW 03 / SOS çagyryň (antidot: N-asetilsistein diňe hassahanada).',
    compositionTk:
      'Işjeň madda: Parasetamol 500 mg. Goşmaça maddalar: mekgejöwen krahmaly, powidon K-30, stearin kislotasy, talk, natriý kroskarmelloza.',
    requiresPrescription: false,
    stockKeywords: ['parasetamol', 'paracetamol', 'panadol', 'efferalgan'],
  },
  {
    bodyParts: ['HEAD', 'BACK', 'JOINTS', 'THROAT', 'GENERAL'],
    keywords: /(baş|bogun|bil|arka|myşsa|çiş|sowuklama|gyzgyn|diş|agyry)/i,
    nameTk: 'Ibuprofen 400 mg (Gerdejik)',
    genericName: 'Ibuprofen',
    categoryTk: 'Steroid däl sowuklama garşy we agyry kesiji (NSAID)',
    dosageAndRecipeTk:
      'Uly adamlar we 12+ ýaş: 200–400 mg nahardan soň (aç garna däl!), her 6–8 sagatdan. Gündelik iň ýokary doza reseptsiz 1200 mg (3 gerdejik). 3 günden köp agyry ýa-da gyzgyn dowam etse lukmana ýüz tutuň.',
    whoCanUseTk:
      'Bogun, myşsa, bil, diş, baş agyrysy we sowuklama bilen bagly gyzgynly 12 ýaşdan uly näsaglar (aşgazan we böwrek keseli ýok bolsa).',
    whoCannotUseTk:
      'Aşgazan ýa-da on iki barmak içege ýarasy, aşgazan gan akmasy, bronhial astma (aspirin astmasy), göwreliligiň 3-nji trimestri, agyr böwrek/ýürek ýetmezçiligi, ýokary gözegçiliksiz gan basyşy.',
    overdoseWarningTk:
      'Artykmaç doza aşgazan gan akmasyna, ýiti garyn agyrysyna, baş aýlanmasyna, böwrek işiniň bozulmagyna we gan basyşynyň düşmegine getirýär. Peredozirowka şübhesinde derrew aşgazan ýuwulmasy we SOS lukmançylyk kömegi gerek.',
    compositionTk:
      'Işjeň madda: Ibuprofen 400 mg. Goşmaça maddalar: mikrokristallin sellýuloza, laktoza monohidrat, kremniý dioksidi, magniý stearaty, gabyk örtügi (gipromelloza, titan dioksidi).',
    requiresPrescription: false,
    stockKeywords: ['ibuprofen', 'nurofen', 'mig', 'ibufen'],
  },
  {
    bodyParts: ['THROAT'],
    keywords: /(bokurdak|üsgülewük|burun|sowuklama|dümew|angina|ses)/i,
    nameTk: 'Strepsils / Lizobakt + Izotoniki deňiz suwy spreýi',
    genericName: 'Amylmetacresol + 2,4-Dichlorobenzyl alcohol / Lysozyme + NaCl 0.9%',
    categoryTk: 'Ýerli bokurdak antiseptigi we burun ýuwujy',
    dosageAndRecipeTk:
      'Bokurdak pastilkasy: her 2–3 sagatdan 1 pastilkany agyzda haýal erediň (günde iň köp 8 pastilka, 30 minut suw içmäň). Burun spreýi: her burun deşigine 1–2 gezek, günde 3–4 gezek.',
    whoCanUseTk:
      '6 ýaşdan uly çagalar we uly adamlar; ýokary dem alyş ýollarynyň ýeňil sowuklamasynda we bokurdak gyjyndyrmasynda.',
    whoCannotUseTk:
      '6 ýaşdan kiçi çagalar (pastilka bogulma howpy sebäpli), düzümindäki efir ýaglaryna ýa-da ýumurtga belogyna (lizosim) allergiýasy bolanlar.',
    overdoseWarningTk:
      'Kadadan artyk kabul etmek aşgazan oňaýsyzlygyna we agyz nemli bardasynyň gyjyndyrmasyna sebäp bolup biler; köp suw içiň we lukmana habar beriň.',
    compositionTk:
      'Işjeň maddalar: Amilmetakrezol 0.6 mg, 2,4-dihlorbenzil spirti 1.2 mg (ýa-da Lizosim 20 mg + Piridoksin 10 mg). Goşmaça: mentol, ewkalip ýagy, şeker/izomalt. Spreý: arassalanan izotoniki deňiz suwy (0.9% NaCl).',
    requiresPrescription: false,
    stockKeywords: ['strepsils', 'lizobakt', 'akwamaris', 'deňiz suwy', 'antiseptik'],
  },
  {
    bodyParts: ['STOMACH'],
    keywords: /(aşgazan|garyn|iç geçme|gusma|iýmit|zäherlenme|ýürek bulan|turşulyk|gastrit)/i,
    nameTk: 'Regidron (Oral regidratasiýa duzy) + Polisorb / Aktiwirlenen kömür',
    genericName: 'Oral Rehydration Salts (ORS) + Silicon Dioxide Colloidal',
    categoryTk: 'Elektrolit dikeldiji we enterosorbent',
    dosageAndRecipeTk:
      'Regidron: 1 paketjigi 1 litr gaýnadylan ýyly suwda erediň we her 5–10 minutdan az-azdan içiň. Enterosorbent: 1 nahar çemçesi ½ bulgur suwda garyp, günde 3 gezek, beýleki dermanlardan we nahardan azyndan 1.5 sagat aralyk bilen.',
    whoCanUseTk:
      'Ähli ýaş toparlary (çagalar, uly adamlar, ýaşulular we göwreli zenanlar) iýmit zäherlenmesinde, iç geçmede we suwsuzlanmada.',
    whoCannotUseTk:
      'Içege ýapylmasy (neprohodimost), ýiti aşgazan gan akmasy, huşsuz ýagdaý, agyr böwrek ýetmezçiligi ýa-da gözegçiliksiz süýji keseli (Regidron glýukoza saklaýar — lukman bilen maslahatlaşmaly).',
    overdoseWarningTk:
      'Regidrony goýy (az suwda) taýýarlamak gipernatremiýa (duz artykmaçlygyna) we gowşaklyga getirip biler. Sorbenleriň artykmaç ulanylmagy iç gatamasyna sebäp bolýar. Güýçli ýiti garyn agyrysy ýa-da ganly iç geçmede DERREW lukmana ýüz tutuň.',
    compositionTk:
      'Regidron (1 paket): Natriý hloridi 3.5 g, Kaliý hloridi 2.5 g, Natriý sitraty 2.9 g, Suwsuz dekstroza (glýukoza) 10.0 g. Enterosorbent: Kolloid kremniý dioksidi 100%.',
    requiresPrescription: false,
    stockKeywords: ['regidron', 'smekta', 'polisorb', 'kömür', 'enterosgel'],
  },
  {
    bodyParts: ['CHEST'],
    keywords: /(döş|kükrek|ýürek|dem gys|basyş|gysylma|takykardiýa)/i,
    nameTk: 'GYSSAGLY LUKMAN BARLAGY — Özbaşdak derman kabul etmäň!',
    genericName: 'Emergency Cardiac / Pulmonary Evaluation',
    categoryTk: 'Gyssagly triage (Kardiologiýa / Pulmonologiýa)',
    dosageAndRecipeTk:
      'Döş agyrysy we dem gysmasynda täze dermanlary özbaşdak kabul etmek HOWPLUDYR! Diňe kardiologyň öň size ýazyp beren şahsy gyssagly serişdesi bar bolsa, onuň görkezmesine eýeriň we DERREW 03 / ALADA SOS düwmesine basyň.',
    whoCanUseTk:
      'Bu ýagdaýda ähli ýaşdaky näsaglara ilkinji nobatda EKG we tiz kömek brigadasynyň barlagy gerekdir.',
    whoCannotUseTk:
      'Gan basyşy pes (<90/60 mmHg) ýagdaýda nitrogliserin ýa-da basyş düşüriji dermanlary kabul etmek ÖRÄN HOWPLUDYR (kollaps döredip biler).',
    overdoseWarningTk:
      'Ýürek we gan basyşy dermanlarynyň artykmaç kabul edilmegi gan basyşynyň birden gaçmagyna we huş ýitirilmegine getirýär. Haýal etmän ALADA SOS çagyryň.',
    compositionTk:
      'Ilkinji kömek: Ýarym oturan ýagdaý, dar eşikleri boşatmak, arassa howa, gan basyşyny we pulsy ölçemek, ALADA SOS arkaly Kardiologiýa brigadasyny çagyrmak.',
    requiresPrescription: true,
    stockKeywords: ['tonometr', 'validol', 'aspirin'],
  },
  {
    bodyParts: ['SKIN'],
    keywords: /(deri|ýara|kesik|ýanyk|çiş|allergiýa|gyzyşma|gijilewük)/i,
    nameTk: 'Hlorgeksidin 0.05% + Dekspantenol (Pantenol) kremi',
    genericName: 'Chlorhexidine digluconate 0.05% + Dexpanthenol 5%',
    categoryTk: 'Spirtsiz antiseptik we deri dikeldiji serişde',
    dosageAndRecipeTk:
      'Ilki ýüzleý ýarany ýa-da kesigi Hlorgeksidin 0.05% ergini bilen ýuwaşja arassalaň. Ýeňil ýanykda (10–15 minut salkyn suwdan soň) ýa-da deri gyzarmasynda Pantenol kremini ýuka gatlak edip günde 2–3 gezek çalyň.',
    whoCanUseTk:
      'Çagalar, uly adamlar, ýaşulular we göwreli zenanlar (diňe daşky ulanyş üçin).',
    whoCannotUseTk:
      'Çuňňur, köp gan akýan ýa-da iriňli ýaralarda we uly meýdanly (2–3-nji derejeli) ýanyklarda özbaşdak bejergi gadagandyr — hirurga ýa-da tiz kömege ýüz tutuň. Gözüň içine düşürmäň.',
    overdoseWarningTk:
      'Daşky ulanyşda peredozirowka seýrek duş gelýär, ýöne içine içmek gadagandyr! Ýalňyşlyk bilen içilen ýagdaýynda aşgazan ýuwulmasy we lukman kömegi gerek.',
    compositionTk:
      'Antiseptik: Hlorgeksidin biglýukonat 0.5 mg/ml, arassalanan suw. Krem: Dekspantenol 50 mg/g, lanolin, wazelin, badam ýagy, setil spirti, arassalanan suw.',
    requiresPrescription: false,
    stockKeywords: ['hlorgeksidin', 'pantenol', 'bepanten', 'plastyr', 'antiseptik'],
  },
  {
    bodyParts: ['BACK', 'JOINTS'],
    keywords: /(bogun|bil|arka|myşsa|süňk|dyz|egin|çiş|uruk)/i,
    nameTk: 'Diklofenak 1% ýa-da Ketoprofen 2.5% gel (Daşky ulanyş)',
    genericName: 'Diclofenac sodium 1% / Ketoprofen 2.5% topical gel',
    categoryTk: 'Ýerli sowuklama garşy we agyry kesiji gel',
    dosageAndRecipeTk:
      'Agyrýan bogun ýa-da myşsa töweregindäki abat derä 2–4 g (ülje ululygynda) gel ýuwaşja sürtülýär, günde 2–3 gezek. Ulanylandan soň elleri sabyn bilen ýuwuň; 7 günden köp lukmansyz ulanmaň.',
    whoCanUseTk:
      '12 ýaşdan uly adamlar we ýaşulular; myşsa dartylmasy, ýeňil uruk, bogun we bil agyrysy üçin.',
    whoCannotUseTk:
      'Açyk ýara, kesik ýa-da ekzemaly derä çalmak gadagan; göwreliligiň 3-nji trimestri; NSAID toparyna allergiýa.',
    overdoseWarningTk:
      'Gaty uly deri meýdanyna köp mukdarda çalmak sistemalaýyn täsir (aşgazan agyrysy, deri gyzarmasy) döredip biler. Gel çalnandan soň güne çykmakdan saklanyň (fotodermatoz howpy).',
    compositionTk:
      'Işjeň madda: Diklofenak natriý 10 mg/g. Goşmaça maddalar: izopropil spirti, propilenglikol, karbomer, lawanda ýagy, arassalanan suw.',
    requiresPrescription: false,
    stockKeywords: ['diklofenak', 'fastum', 'woltaren', 'ketoprofen'],
  },
];

async function callConfiguredLlmForMedicines(params: {
  symptoms: string;
  bodyPart: BodyPartId;
  questionnaire?: SymptomQuestionnaireInput;
  patientContextTk: string;
}): Promise<{
  provider: string;
  clinicalSummaryTk: string;
  recommendedMedicines: DetailedMedicineInfo[];
  followUpQuestionsTk: string[];
} | null> {
  const config = await prisma.aiAgentConfig.findUnique({ where: { id: 'default' } });
  const envGeminiKey = process.env.GEMINI_API_KEY?.trim() || null;

  let vaultApiKey: string | null = null;
  if (config?.isActive && config.encryptedApiKey && config.keyIv && config.keyAuthTag) {
    try {
      vaultApiKey = decryptApiKey({
        encryptedApiKey: config.encryptedApiKey,
        keyIv: config.keyIv,
        keyAuthTag: config.keyAuthTag,
      });
    } catch {
      vaultApiKey = null;
    }
  }

  const apiKey = vaultApiKey || envGeminiKey;
  if (!apiKey) return null;

  const provider = vaultApiKey && config ? config.provider : 'GEMINI';
  const modelName =
    (vaultApiKey && config?.modelName) || process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const temperature = config?.temperature ?? 0.25;
  const baseUrl = vaultApiKey ? config?.baseUrl : null;
  const systemPromptTk =
    config?.systemPromptTk ||
    'Sen ALADA AI Dermanhana we saglyk maslahatçysy. Diňe Türkmen dilinde takyk we howpsuz maslahat ber.';

  const prompt = [
    `Sen ALADA AI Dermanhana kliniki gözleg agentisiň. Diňe TÜRKMEN dilinde (ä, ö, ü, ý, ň, ž, ş, ç) dogry, takyk, howpsuz lukmançylyk maglumatyny ber.`,
    `Agyrýan ýer: ${BODY_PART_LABELS_TK[params.bodyPart]} (${params.bodyPart})`,
    `Alamatlar: ${params.symptoms}`,
    `Gysga sorag jogaplary: ${JSON.stringify(params.questionnaire ?? {})}`,
    `Näsag barada: ${params.patientContextTk}`,
    `Diňe arassa JSON görnüşinde jogap ber (markdown bloksyz), şeýle struktura bilen:`,
    `{`,
    `  "clinicalSummaryTk": "2-3 sözlemden ybarat umumy düşündiriş we howpsuzlyk maslahaty",`,
    `  "followUpQuestionsTk": ["gysga takyklaýjy sorag 1", "sorag 2"],`,
    `  "recommendedMedicines": [`,
    `    {`,
    `      "nameTk": "Dermanyň ady we dozasy",`,
    `      "genericName": "Halkara INN ady",`,
    `      "categoryTk": "Dermanyň topary",`,
    `      "dosageAndRecipeTk": "Takyk resepti we kabul ediş düzgüni",`,
    `      "whoCanUseTk": "Kimlere ulanmak bolýar",`,
    `      "whoCannotUseTk": "Kimlere ulanmak bolmaýar (garşy görkezmeler)",`,
    `      "overdoseWarningTk": "Peredozirowka howpy, alamatlary we çäreler",`,
    `      "compositionTk": "Içiniň doly düzümi (işjeň we goşmaça maddalar)",`,
    `      "requiresPrescription": false,`,
    `      "stockKeywords": ["açar söz 1", "açar söz 2"]`,
    `    }`,
    `  ]`,
    `}`,
  ].join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);

  try {
    let rawText = '';
    if (provider === 'GEMINI') {
      const endpoint =
        baseUrl?.trim() ||
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
      const response = await fetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: Math.min(0.35, Math.max(0.05, temperature)),
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!response.ok) return null;
      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
    } else {
      const base = (baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: modelName,
          temperature: Math.min(0.35, Math.max(0.05, temperature)),
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPromptTk },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!response.ok) return null;
      const json = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = json.choices?.[0]?.message?.content?.trim() ?? '';
    }

    if (!rawText) return null;
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as {
      clinicalSummaryTk?: string;
      followUpQuestionsTk?: string[];
      recommendedMedicines?: DetailedMedicineInfo[];
    };

    if (!Array.isArray(parsed.recommendedMedicines) || parsed.recommendedMedicines.length === 0) {
      return null;
    }

    return {
      provider: `${provider} (${modelName})`,
      clinicalSummaryTk:
        parsed.clinicalSummaryTk ??
        'AI Agent alamatlaryňyzy seljerdi. Aşakdaky dermanlaryň düzümini we garşy görkezmelerini üns bilen okaň.',
      recommendedMedicines: parsed.recommendedMedicines.slice(0, 4),
      followUpQuestionsTk: Array.isArray(parsed.followUpQuestionsTk)
        ? parsed.followUpQuestionsTk.slice(0, 3)
        : [],
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchMedicineWithAiAgent(params: {
  symptoms: string;
  bodyPart: BodyPartId;
  questionnaire?: SymptomQuestionnaireInput;
  patientContextTk: string;
}): Promise<PharmacyAiAgentOutput> {
  // 1. Try Live AI API Agent using Super Admin Vault's encrypted API key
  const liveReply = await callConfiguredLlmForMedicines(params);
  if (liveReply) {
    return {
      aiMode: 'LIVE_LLM_AGENT',
      providerUsed: liveReply.provider,
      bodyPartLabelTk: BODY_PART_LABELS_TK[params.bodyPart],
      clinicalSummaryTk: liveReply.clinicalSummaryTk,
      recommendedMedicines: liveReply.recommendedMedicines,
      followUpQuestionsTk: liveReply.followUpQuestionsTk,
    };
  }

  // 2. Deterministic Turkmen clinical pharmacopoeia fallback (always works 100% offline/without key)
  const combined = `${params.symptoms} ${BODY_PART_LABELS_TK[params.bodyPart]}`;
  const matched = TURKMEN_MEDICINE_CATALOG.filter(
    (item) => item.bodyParts.includes(params.bodyPart) || item.keywords.test(combined),
  );

  // Prioritize exact bodyPart match first
  const sorted = [...matched].sort((a, b) => {
    const aExact = a.bodyParts.includes(params.bodyPart) ? 1 : 0;
    const bExact = b.bodyParts.includes(params.bodyPart) ? 1 : 0;
    return bExact - aExact;
  });

  const selected = (sorted.length > 0 ? sorted : TURKMEN_MEDICINE_CATALOG.slice(0, 2)).slice(0, 3);

  const q = params.questionnaire;
  const safetyNotes: string[] = [];
  if (q?.isPregnant) {
    safetyNotes.push('Göwrelilik belligi bar — islendik dermany diňe ginekolog-lukmanyň rugsady bilen kabul ediň.');
  }
  if (q?.ageGroup === 'CHILD') {
    safetyNotes.push('Çaga üçin doza hökman beden agramyna görä pediatr ýa-da dermanhanaçy tarapyndan hasaplanmalydyr.');
  }
  if (q?.ageGroup === 'ELDERLY') {
    safetyNotes.push('Ýaşuly näsaglarda böwrek, ýürek we gan basyşy dermanlary bilen utgaşmasyny barlamak zerurdyr.');
  }
  if (q?.allergies && q.allergies.trim().length > 0) {
    safetyNotes.push(`Görkezilen allergiýa (${q.allergies.trim()}): dermanyň düzümini hökman deňeşdiriň.`);
  }

  const clinicalSummaryTk = [
    `"${BODY_PART_LABELS_TK[params.bodyPart]}" zolagy boýunça alamatlar seljerildi.`,
    q?.painLevel ? `Agyry derejesi: ${q.painLevel}/10.` : '',
    q?.hasFever ? `Beden gyzgyny bar${q.temperatureC ? ` (${q.temperatureC}°C)` : ''}.` : '',
    ...safetyNotes,
  ]
    .filter(Boolean)
    .join(' ');

  const followUpQuestionsTk = [
    'Bu alamatlar takyk näçe sagat ýa-da gün bäri dowam edýär?',
    'Häzirki wagtda başga gündelik derman (gan basyşy, süýji keseli, ýürek) kabul edýärsiňizmi?',
    'Beden gyzgyny 38.5°C-dan ýokary galýarmy ýa-da dem alyş kynlaşýarmy?',
  ];

  return {
    aiMode: 'CLINICAL_KNOWLEDGE_BASE',
    providerUsed: 'ALADA Turkmen Pharmacopoeia Engine',
    bodyPartLabelTk: BODY_PART_LABELS_TK[params.bodyPart],
    clinicalSummaryTk,
    recommendedMedicines: selected.map(({ bodyParts: _b, keywords: _k, ...med }) => med),
    followUpQuestionsTk,
  };
}
