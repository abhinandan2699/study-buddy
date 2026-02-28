import fs from 'fs';
import path from 'path';
import type { SlideChunk, Citation } from '@studybuddy/shared';
import { config } from '../config.js';
import { getEmbeddings } from './embeddings.js';

interface IndexEntry {
  courseId: string;
  lectureId: string;
  slideNumber: number;
  text: string;
  embedding: number[];
}

export class VectorIndex {
  private entries: IndexEntry[] = [];
  private cacheLoaded = false;

  /** Build or rebuild the index for given chunks */
  async buildIndex(chunks: Array<{ courseId: string; lectureId: string; slideNumber: number; text: string }>): Promise<void> {
    if (chunks.length === 0) {
      console.log('[vectorIndex] No chunks to index');
      return;
    }

    // Try loading from cache
    const cached = this.loadCache();
    const cachedMap = new Map<string, number[]>();
    if (cached) {
      for (const entry of cached) {
        cachedMap.set(`${entry.courseId}/${entry.lectureId}/${entry.slideNumber}`, entry.embedding);
      }
    }

    // Find chunks that need new embeddings
    const needEmbedding: Array<{ index: number; text: string }> = [];
    const entries: IndexEntry[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const key = `${chunk.courseId}/${chunk.lectureId}/${chunk.slideNumber}`;
      const cachedEmb = cachedMap.get(key);
      if (cachedEmb) {
        entries.push({ ...chunk, embedding: cachedEmb });
      } else {
        needEmbedding.push({ index: i, text: chunk.text });
        entries.push({ ...chunk, embedding: [] }); // placeholder
      }
    }

    console.log(`[vectorIndex] ${cachedMap.size} cached, ${needEmbedding.length} need embedding`);

    // Batch embed missing chunks
    if (needEmbedding.length > 0) {
      const batchSize = 100;
      for (let i = 0; i < needEmbedding.length; i += batchSize) {
        const batch = needEmbedding.slice(i, i + batchSize);
        const texts = batch.map(b => b.text);
        try {
          const embeddings = await getEmbeddings(texts);
          for (let j = 0; j < batch.length; j++) {
            entries[batch[j].index].embedding = embeddings[j];
          }
        } catch (err) {
          console.error('[vectorIndex] Embedding batch failed:', err);
          // Fill with zero vectors so we don't crash
          for (const b of batch) {
            entries[b.index].embedding = new Array(256).fill(0);
          }
        }
      }
    }

    this.entries = entries;
    this.saveCache();
    console.log(`[vectorIndex] Index built with ${this.entries.length} entries`);
  }

  /** Query the index: return top-K slides + neighbor expansion */
  async query(
    queryText: string,
    courseId: string,
    lectureId: string,
    topK = 4
  ): Promise<Citation[]> {
    // Filter entries to this course/lecture
    const pool = this.entries.filter(e => e.courseId === courseId && e.lectureId === lectureId);
    if (pool.length === 0) return [];

    let queryEmb: number[];
    try {
      const embs = await getEmbeddings([queryText]);
      queryEmb = embs[0];
    } catch (err) {
      console.error('[vectorIndex] Query embedding failed:', err);
      return [];
    }

    // Compute cosine similarity
    const scored = pool.map(entry => ({
      entry,
      score: cosineSimilarity(queryEmb, entry.embedding),
    }));

    scored.sort((a, b) => b.score - a.score);
    const topResults = scored.slice(0, topK);

    // Expand with ±1 neighbors, deduped
    const slideNumbers = new Set<number>();
    for (const r of topResults) {
      slideNumbers.add(r.entry.slideNumber);
      slideNumbers.add(r.entry.slideNumber - 1);
      slideNumbers.add(r.entry.slideNumber + 1);
    }

    const allSlides = pool.filter(e => slideNumbers.has(e.slideNumber));
    allSlides.sort((a, b) => a.slideNumber - b.slideNumber);

    // Deduplicate
    const seen = new Set<number>();
    const citations: Citation[] = [];
    for (const slide of allSlides) {
      if (!seen.has(slide.slideNumber)) {
        seen.add(slide.slideNumber);
        citations.push({
          slide: slide.slideNumber,
          excerpt: slide.text.slice(0, 200),
        });
      }
    }

    return citations;
  }

  /** Get full slide text for the cited slides */
  getSlideTexts(courseId: string, lectureId: string, slideNumbers: number[]): string {
    const slideSet = new Set(slideNumbers);
    return this.entries
      .filter(e => e.courseId === courseId && e.lectureId === lectureId && slideSet.has(e.slideNumber))
      .sort((a, b) => a.slideNumber - b.slideNumber)
      .map(e => `[Slide ${e.slideNumber}]\n${e.text}`)
      .join('\n\n');
  }

  private loadCache(): IndexEntry[] | null {
    try {
      if (fs.existsSync(config.embeddingCachePath)) {
        const data = JSON.parse(fs.readFileSync(config.embeddingCachePath, 'utf-8'));
        console.log(`[vectorIndex] Loaded cache from ${config.embeddingCachePath}`);
        return data;
      }
    } catch (err) {
      console.warn('[vectorIndex] Cache load failed:', err);
    }
    return null;
  }

  private saveCache(): void {
    try {
      const dir = path.dirname(config.embeddingCachePath);
      if (!dir) return;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(config.embeddingCachePath, JSON.stringify(this.entries));
      console.log(`[vectorIndex] Cache saved to ${config.embeddingCachePath}`);
    } catch (err) {
      console.warn('[vectorIndex] Cache save failed:', err);
    }
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}
