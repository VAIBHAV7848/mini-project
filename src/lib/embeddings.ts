/**
 * Engine 02 (DSA & SE) — Multi-Provider Dense Embedding Engine
 *
 * Provides L2-normalized dense embeddings across:
 *   1. OpenAI-compatible embeddings API (when EMBEDDING_API_KEY or OPENAI_API_KEY is configured)
 *   2. Google Gemini embeddings API (when GEMINI_API_KEY is configured)
 *   3. Deterministic local semantic feature-hashed 256-d vectorizer (local-semantic-v1)
 *      combining domain concept ontology mapping, unigrams, bigrams, and character n-grams.
 */

export interface EmbeddingBatchResult {
  embeddings: number[][];
  provider: string;
  dimensions: number;
}

const LOCAL_EMBEDDING_DIM = 256;

const DOMAIN_CONCEPT_GROUPS: ReadonlyArray<{ concept: string; terms: string[] }> = [
  {
    concept: 'concept_frontend_web',
    terms: ['react', 'nextjs', 'next', 'typescript', 'javascript', 'tailwind', 'css', 'html', 'ui', 'ux', 'frontend', 'fullstack', 'ssr', 'dashboard', 'figma', 'wireframe'],
  },
  {
    concept: 'concept_backend_api',
    terms: ['backend', 'api', 'rest', 'graphql', 'node', 'nodejs', 'express', 'microservice', 'server', 'route', 'webhook', 'endpoint', 'zod', 'validation'],
  },
  {
    concept: 'concept_database_ledger',
    terms: ['database', 'db', 'sql', 'postgres', 'postgresql', 'sqlite', 'prisma', 'schema', 'migration', 'acid', 'ledger', 'transaction', 'double', 'entry', 'paise', 'reconciliation'],
  },
  {
    concept: 'concept_payments_escrow',
    terms: ['payment', 'payments', 'checkout', 'upi', 'cashfree', 'utr', 'qr', 'gateway', 'billing', 'payout', 'settlement', 'escrow', 'deposit', 'release', 'refund', 'wallet', 'fee'],
  },
  {
    concept: 'concept_security_crypto',
    terms: ['security', 'crypto', 'cryptography', 'sha256', 'hash', 'checksum', 'merkle', 'tamper', 'proof', 'inclusion', 'audit', 'hmac', 'rbac', 'auth', 'oauth', 'session', 'token'],
  },
  {
    concept: 'concept_systems_os',
    terms: ['concurrency', 'mutex', 'lock', 'deadlock', 'fsm', 'state', 'machine', 'watchdog', 'timeout', 'scheduler', 'threads', 'distributed', 'race', 'fifo'],
  },
  {
    concept: 'concept_ai_rag',
    terms: ['ai', 'ml', 'rag', 'llm', 'embedding', 'embeddings', 'vector', 'semantic', 'retrieval', 'groq', 'whisper', 'transcription', 'chunk', 'cosine', 'nlp', 'python', 'pytorch'],
  },
  {
    concept: 'concept_dispute_arbitration',
    terms: ['dispute', 'arbitration', 'arbitrator', 'reviewer', 'ruling', 'evidence', 'exhibit', 'deliverable', 'acceptance', 'criteria', 'checklist', 'defect', 'rejection', 'claim'],
  },
  {
    concept: 'concept_devops_cloud',
    terms: ['devops', 'docker', 'kubernetes', 'ci', 'cd', 'pipeline', 'deploy', 'deployment', 'vercel', 'cloud', 'monitoring', 'telemetry', 'terraform', 'probe'],
  },
  {
    concept: 'concept_mobile_app',
    terms: ['mobile', 'android', 'ios', 'flutter', 'reactnative', 'apk', 'testflight', 'offline', 'sensor'],
  },
];

const TERM_TO_CONCEPTS: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const group of DOMAIN_CONCEPT_GROUPS) {
    for (const term of group.terms) {
      const existing = map.get(term) || [];
      existing.push(group.concept);
      map.set(term, existing);
    }
  }
  return map;
})();

function fnv1aHash(str: string, seed: number): number {
  let h = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function normalizeSemanticTokens(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/\bnext\.js\b/g, 'nextjs')
    .replace(/\breact\.js\b/g, 'react')
    .replace(/\bnode\.js\b/g, 'nodejs')
    .replace(/\breact-native\b/g, 'reactnative')
    .replace(/\bsha-256\b/g, 'sha256')
    .replace(/\bci\/cd\b/g, 'ci cd')
    .replace(/[-_/]/g, ' ');

  return normalized
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1);
}

export function l2Normalize(vector: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < vector.length; i++) {
    normSq += vector[i] * vector[i];
  }
  if (normSq === 0) return vector;
  const invNorm = 1 / Math.sqrt(normSq);
  return vector.map((v) => Number((v * invNorm).toFixed(6)));
}

function addHashedFeature(vec: number[], feature: string, weight: number): void {
  const h1 = fnv1aHash(feature, 0x9e3779b1);
  const h2 = fnv1aHash(feature, 0x85ebca6b);
  const index = h1 % vec.length;
  const sign = (h2 & 1) === 0 ? 1 : -1;
  vec[index] += sign * weight;
}

export function computeLocalSemanticEmbedding(text: string, dim = LOCAL_EMBEDDING_DIM): number[] {
  const vec = new Array<number>(dim).fill(0);
  const tokens = normalizeSemanticTokens(text);

  if (tokens.length === 0) {
    return vec;
  }

  // 1. Word unigrams + concept cluster expansion
  for (const token of tokens) {
    addHashedFeature(vec, `w:${token}`, 1.0);

    const concepts = TERM_TO_CONCEPTS.get(token);
    if (concepts) {
      for (const concept of concepts) {
        addHashedFeature(vec, `c:${concept}`, 1.45);
      }
    }

    // Bounded subword character 3-grams and 4-grams for morphology without drowning out word signals
    if (token.length >= 4 && token.length <= 14) {
      const gramWeight = 0.14 / Math.sqrt(Math.max(1, token.length - 3));
      for (let i = 0; i <= token.length - 3; i++) {
        addHashedFeature(vec, `g3:${token.slice(i, i + 3)}`, gramWeight);
      }
      if (token.length >= 5) {
        for (let i = 0; i <= token.length - 4; i++) {
          addHashedFeature(vec, `g4:${token.slice(i, i + 4)}`, gramWeight * 1.25);
        }
      }
    }
  }

  // 2. Word bigrams for phrase fidelity
  for (let i = 0; i < tokens.length - 1; i++) {
    addHashedFeature(vec, `b:${tokens[i]}_${tokens[i + 1]}`, 0.85);
  }

  return l2Normalize(vec);
}

async function fetchOpenAiCompatibleEmbeddings(
  texts: string[],
  apiKey: string,
  model: string,
  baseUrl: string
): Promise<EmbeddingBatchResult> {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/embeddings`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      input: texts.map((t) => t.slice(0, 8000)),
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Embeddings API error (${res.status}): ${body}`);
  }

  const data = await res.json();
  const rows = Array.isArray(data?.data) ? data.data : [];
  if (rows.length !== texts.length) {
    throw new Error('Embeddings API returned mismatched batch count.');
  }

  const embeddings = rows
    .sort((a: { index: number }, b: { index: number }) => a.index - b.index)
    .map((item: { embedding: number[] }) => l2Normalize(item.embedding));

  return {
    embeddings,
    provider: `openai:${model}`,
    dimensions: embeddings[0]?.length || 0,
  };
}

async function fetchGeminiEmbeddings(
  texts: string[],
  apiKey: string,
  model = 'text-embedding-004'
): Promise<EmbeddingBatchResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: `models/${model}`,
        content: { parts: [{ text: text.slice(0, 8000) }] },
      })),
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini Embeddings error (${res.status}): ${body}`);
  }

  const data = await res.json();
  const embeddingsRaw = Array.isArray(data?.embeddings) ? data.embeddings : [];
  if (embeddingsRaw.length !== texts.length) {
    throw new Error('Gemini Embeddings API returned mismatched batch count.');
  }

  const embeddings = embeddingsRaw.map((e: { values: number[] }) => l2Normalize(e.values));
  return {
    embeddings,
    provider: `gemini:${model}`,
    dimensions: embeddings[0]?.length || 0,
  };
}

export function getActiveEmbeddingProviderName(): string {
  if (process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY) {
    return `openai:${process.env.EMBEDDING_MODEL || 'text-embedding-3-small'}`;
  }
  if (process.env.GEMINI_API_KEY) {
    return `gemini:${process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004'}`;
  }
  return 'local-semantic-v2';
}

/**
 * Generates L2-normalized dense vector embeddings for a batch of text chunks.
 * Automatically falls back to local-semantic-v1 if remote provider keys are absent or fail.
 */
export async function embedTexts(texts: string[]): Promise<EmbeddingBatchResult> {
  if (texts.length === 0) {
    return {
      embeddings: [],
      provider: getActiveEmbeddingProviderName(),
      dimensions: LOCAL_EMBEDDING_DIM,
    };
  }

  const openAiKey = process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY;
  if (openAiKey && process.env.NODE_ENV !== 'test') {
    const model = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';
    const baseUrl = process.env.EMBEDDING_API_URL || 'https://api.openai.com/v1';
    try {
      return await fetchOpenAiCompatibleEmbeddings(texts, openAiKey, model, baseUrl);
    } catch (err) {
      console.warn('[Embeddings] OpenAI-compatible embedding call failed, falling back to local-semantic-v1:', err);
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey && process.env.NODE_ENV !== 'test') {
    const model = process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004';
    try {
      return await fetchGeminiEmbeddings(texts, geminiKey, model);
    } catch (err) {
      console.warn('[Embeddings] Gemini embedding call failed, falling back to local-semantic-v1:', err);
    }
  }

  return {
    embeddings: texts.map((t) => computeLocalSemanticEmbedding(t, LOCAL_EMBEDDING_DIM)),
    provider: 'local-semantic-v2',
    dimensions: LOCAL_EMBEDDING_DIM,
  };
}

export async function embedSingleText(text: string): Promise<{
  embedding: number[];
  provider: string;
  dimensions: number;
}> {
  const res = await embedTexts([text]);
  return {
    embedding: res.embeddings[0] || [],
    provider: res.provider,
    dimensions: res.dimensions,
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  const sim = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(0, Math.min(1, Number(sim.toFixed(6))));
}

export function parseEmbeddingJson(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}
