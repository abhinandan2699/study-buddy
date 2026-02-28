import OpenAI from 'openai';
import { config } from '../config.js';

let openaiClient: OpenAI | null = null;

function getClient(): OpenAI {
  if (openaiClient) return openaiClient;

  if (config.llmProvider === 'azure') {
    openaiClient = new OpenAI({
      apiKey: config.azureOpenaiApiKey,
      baseURL: `${config.azureOpenaiEndpoint}/openai/deployments/${config.embeddingModel}`,
      defaultQuery: { 'api-version': '2024-02-01' },
      defaultHeaders: { 'api-key': config.azureOpenaiApiKey },
    });
  } else {
    openaiClient = new OpenAI({ apiKey: config.openaiApiKey });
  }
  return openaiClient;
}

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  const client = getClient();
  const truncated = texts.map(t => t.slice(0, 8000)); // safety truncation

  const response = await client.embeddings.create({
    model: config.embeddingModel,
    input: truncated,
  });

  // Sort by index to maintain order
  const sorted = response.data.sort((a, b) => a.index - b.index);
  return sorted.map(d => d.embedding);
}
