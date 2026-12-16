import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  DEFAULT_SYSTEM_PROMPT_TK,
  ensureAiVaultDefaults,
  generateGroundedAiReply,
  searchHerbalKnowledge,
  seedStarterHerbalBook,
  splitDocumentIntoChunks,
} from '../services/herbalRagEngine.js';
import { encryptApiKey } from '../utils/crypto-vault.js';
import { HttpError } from '../utils/http-error.js';

export const adminAiRouter = Router();

// ---------------------------------------------------------------------------
// GET /api/alada-core-admin/ai/config — Masked AI Agent Vault configuration
// ---------------------------------------------------------------------------
adminAiRouter.get('/config', async (req, res, next) => {
  try {
    await ensureAiVaultDefaults(req.auth?.sub);
    const [config, documentsCount, chunksCount] = await Promise.all([
      prisma.aiAgentConfig.findUnique({ where: { id: 'default' } }),
      prisma.knowledgeDocument.count(),
      prisma.knowledgeChunk.count(),
    ]);

    res.json({
      success: true,
      data: {
        config: {
          provider: config?.provider ?? 'GEMINI',
          modelName: config?.modelName ?? 'gemini-2.5-flash',
          baseUrl: config?.baseUrl ?? null,
          hasApiKey: Boolean(config?.encryptedApiKey),
          keyMask: config?.keyMask ?? null,
          systemPromptTk: config?.systemPromptTk ?? DEFAULT_SYSTEM_PROMPT_TK,
          temperature: config?.temperature ?? 0.2,
          isActive: config?.isActive ?? true,
          updatedAt: config?.updatedAt?.toISOString() ?? null,
        },
        knowledgeStats: {
          documentsCount,
          chunksCount,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// PUT /api/alada-core-admin/ai/config — Encrypt & save LLM API Key + Guardrails
// ---------------------------------------------------------------------------
const UpdateAiConfigSchema = z.object({
  provider: z.enum(['GEMINI', 'OPENAI', 'CUSTOM_OPENAI_COMPATIBLE']).optional(),
  modelName: z.string().trim().min(2).max(120).optional(),
  baseUrl: z.string().trim().url('URL formaty nädogry').optional().nullable().or(z.literal('')),
  apiKey: z.string().trim().min(6).optional().nullable(),
  clearApiKey: z.boolean().optional(),
  systemPromptTk: z.string().trim().min(20).max(4000).optional(),
  temperature: z.coerce.number().min(0).max(1).optional(),
  isActive: z.boolean().optional(),
});

adminAiRouter.put('/config', validate(UpdateAiConfigSchema), async (req, res, next) => {
  try {
    await ensureAiVaultDefaults(req.auth?.sub);
    const body = req.validated!.body as z.infer<typeof UpdateAiConfigSchema>;

    const secretUpdate = body.clearApiKey
      ? { encryptedApiKey: null, keyIv: null, keyAuthTag: null, keyMask: null }
      : body.apiKey
        ? encryptApiKey(body.apiKey)
        : {};

    const updated = await prisma.aiAgentConfig.update({
      where: { id: 'default' },
      data: {
        ...(body.provider !== undefined ? { provider: body.provider } : {}),
        ...(body.modelName !== undefined ? { modelName: body.modelName } : {}),
        ...(body.baseUrl !== undefined ? { baseUrl: body.baseUrl || null } : {}),
        ...(body.systemPromptTk !== undefined ? { systemPromptTk: body.systemPromptTk } : {}),
        ...(body.temperature !== undefined ? { temperature: body.temperature } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...secretUpdate,
        updatedByAdminId: req.auth!.sub,
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'AI_VAULT_CONFIG_UPDATED',
      targetEntity: 'AiAgentConfig',
      targetId: updated.id,
      details: {
        provider: updated.provider,
        modelName: updated.modelName,
        apiKeyChanged: Boolean(body.apiKey || body.clearApiKey),
        isActive: updated.isActive,
      },
    });

    res.json({
      success: true,
      data: {
        config: {
          provider: updated.provider,
          modelName: updated.modelName,
          baseUrl: updated.baseUrl,
          hasApiKey: Boolean(updated.encryptedApiKey),
          keyMask: updated.keyMask,
          systemPromptTk: updated.systemPromptTk,
          temperature: updated.temperature,
          isActive: updated.isActive,
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/alada-core-admin/ai/test — Sandbox test RAG + LLM connection
// ---------------------------------------------------------------------------
const TestAiSchema = z.object({
  query: z.string().trim().min(2).default('Üsgülewük we bokurdak agyry üçin haýsy ösümlik peýdaly?'),
});

adminAiRouter.post('/test', validate(TestAiSchema), async (req, res, next) => {
  try {
    const { query } = req.validated!.body as z.infer<typeof TestAiSchema>;
    const matches = await searchHerbalKnowledge(query, 3);
    const reply = await generateGroundedAiReply({
      symptoms: query,
      matches,
      patientContextTk: 'Admin synag soragy (allergiýa görkezilmedik)',
    });

    res.json({
      success: true,
      data: {
        query,
        aiMode: reply.aiMode,
        summaryTk: reply.summaryTk,
        matchedSources: matches.map((m) => ({
          plantNameTk: m.plantNameTk,
          sourceBook: m.sourceBook,
          volume: m.volume,
          pageRef: m.pageRef,
          score: m.score,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/alada-core-admin/ai/documents — List knowledge base documents
// ---------------------------------------------------------------------------
adminAiRouter.get('/documents', async (_req, res, next) => {
  try {
    const documents = await prisma.knowledgeDocument.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        sourceBook: true,
        volume: true,
        fileName: true,
        mimeType: true,
        status: true,
        chunkCount: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    res.json({ success: true, data: { documents } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/alada-core-admin/ai/documents — Upload & Train/Index Document
// ---------------------------------------------------------------------------
const UploadDocumentSchema = z.object({
  title: z.string().trim().min(2, 'Resminamanyň adyny giriziň').max(200),
  sourceBook: z
    .string()
    .trim()
    .min(2)
    .max(200)
    .default('Türkmenistanyň dermanlyk ösümlikleri'),
  volume: z.string().trim().max(80).optional().nullable(),
  fileName: z.string().trim().min(1).max(160).default('kitap.txt'),
  mimeType: z.string().trim().max(100).default('text/plain'),
  content: z.string().trim().min(20, 'Resminamanyň mazmuny azyndan 20 nyşan bolmaly'),
});

adminAiRouter.post('/documents', validate(UploadDocumentSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof UploadDocumentSchema>;
    const chunks = splitDocumentIntoChunks(body.content);

    if (chunks.length === 0) {
      throw HttpError.badRequest('Resminamadan indekslenek tekst bölegi tapylmady');
    }

    const doc = await prisma.knowledgeDocument.create({
      data: {
        title: body.title,
        sourceBook: body.sourceBook,
        volume: body.volume ?? null,
        fileName: body.fileName,
        mimeType: body.mimeType,
        status: 'READY',
        chunkCount: chunks.length,
        rawContent: body.content,
        uploadedByAdminId: req.auth!.sub,
        chunks: {
          create: chunks.map((c) => ({
            chunkIndex: c.chunkIndex,
            plantNameTk: c.plantNameTk,
            symptomsTags: c.symptomsTags,
            pageRef: body.volume ? `${body.volume}, bölek ${c.chunkIndex + 1}` : `Bölek ${c.chunkIndex + 1}`,
            content: c.content,
          })),
        },
      },
      select: {
        id: true,
        title: true,
        sourceBook: true,
        volume: true,
        fileName: true,
        mimeType: true,
        status: true,
        chunkCount: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'AI_KNOWLEDGE_DOCUMENT_UPLOADED',
      targetEntity: 'KnowledgeDocument',
      targetId: doc.id,
      details: { title: doc.title, sourceBook: doc.sourceBook, chunkCount: doc.chunkCount },
    });

    res.status(201).json({ success: true, data: { document: doc } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/alada-core-admin/ai/documents/:id/reindex — Re-chunk & Re-train
// ---------------------------------------------------------------------------
adminAiRouter.post('/documents/:id/reindex', async (req, res, next) => {
  try {
    const docId = String(req.params.id);
    const existing = await prisma.knowledgeDocument.findUnique({ where: { id: docId } });
    if (!existing) {
      throw HttpError.notFound('Bilim resminamasy tapylmady');
    }

    const chunks = splitDocumentIntoChunks(existing.rawContent);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.knowledgeChunk.deleteMany({ where: { documentId: docId } });
      return tx.knowledgeDocument.update({
        where: { id: docId },
        data: {
          status: 'READY',
          chunkCount: chunks.length,
          chunks: {
            create: chunks.map((c) => ({
              chunkIndex: c.chunkIndex,
              plantNameTk: c.plantNameTk,
              symptomsTags: c.symptomsTags,
              pageRef: existing.volume
                ? `${existing.volume}, bölek ${c.chunkIndex + 1}`
                : `Bölek ${c.chunkIndex + 1}`,
              content: c.content,
            })),
          },
        },
        select: { id: true, title: true, status: true, chunkCount: true, updatedAt: true },
      });
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'AI_KNOWLEDGE_DOCUMENT_REINDEXED',
      targetEntity: 'KnowledgeDocument',
      targetId: docId,
      details: { chunkCount: updated.chunkCount },
    });

    res.json({ success: true, data: { document: updated } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// DELETE /api/alada-core-admin/ai/documents/:id — Remove document from RAG
// ---------------------------------------------------------------------------
adminAiRouter.delete('/documents/:id', async (req, res, next) => {
  try {
    const docId = String(req.params.id);
    const existing = await prisma.knowledgeDocument.findUnique({
      where: { id: docId },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw HttpError.notFound('Bilim resminamasy tapylmady');
    }

    await prisma.knowledgeDocument.delete({ where: { id: docId } });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'AI_KNOWLEDGE_DOCUMENT_DELETED',
      targetEntity: 'KnowledgeDocument',
      targetId: docId,
      details: { title: existing.title },
    });

    res.json({ success: true, data: { deletedId: docId } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/alada-core-admin/ai/seed-herbal-books — 1-click starter Turkmen corpus
// ---------------------------------------------------------------------------
adminAiRouter.post('/seed-herbal-books', async (req, res, next) => {
  try {
    const result = await seedStarterHerbalBook(req.auth!.sub);
    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'AI_HERBAL_STARTER_SEEDED',
      targetEntity: 'KnowledgeDocument',
      targetId: result.documentId,
      details: result,
    });
    res.status(result.alreadyExists ? 200 : 201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});
