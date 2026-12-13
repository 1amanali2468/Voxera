import { generateEmbedding } from "../Configs/gemini.js";

const stripHtml = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const chunkText = (text, size = 600, overlap = 100) => {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const chunks = [];
  for (let i = 0; i < clean.length && chunks.length < 25; i += size - overlap) {
    chunks.push(clean.slice(i, i + size));
  }
  return chunks;
};

export const fetchWebsiteText = async (url) => {
  const parsed = new URL(url);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http/https URLs are supported");
  }
  const res = await fetch(parsed.toString(), {
    signal: AbortSignal.timeout(8000),
    headers: { "User-Agent": "VoxeraBot/1.0" },
  });
  if (!res.ok) throw new Error(`Failed to fetch website (${res.status})`);
  return stripHtml(await res.text());
};

const cosineSimilarity = (a, b) => {
  if (!a?.length || a.length !== b?.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
};

const keywordScore = (query, text) => {
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  const lower = text.toLowerCase();
  return words.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0);
};

export const retrieveContext = async ({ chunks, query, apikey, topK = 3 }) => {
  if (!chunks?.length) return [];

  const hasEmbeddings = chunks.some((c) => c.embedding?.length);
  const queryEmbedding = hasEmbeddings
    ? await generateEmbedding({ text: query, apikey })
    : null;

  return chunks
    .map((chunk) => ({
      text: chunk.text,
      score: queryEmbedding && chunk.embedding?.length
        ? cosineSimilarity(queryEmbedding, chunk.embedding)
        : keywordScore(query, chunk.text),
    }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((c) => c.text);
};
