import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),

  // Lecture root directory
  lectureRoot: path.resolve(__dirname, '../../..', process.env.LECTURE_ROOT || 'lectures'),

  // LLM provider
  llmProvider: (process.env.LLM_PROVIDER || 'openai') as 'openai' | 'azure',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  azureOpenaiEndpoint: process.env.AZURE_OPENAI_ENDPOINT || '',
  azureOpenaiApiKey: process.env.AZURE_OPENAI_API_KEY || '',
  azureOpenaiDeployment: process.env.AZURE_OPENAI_DEPLOYMENT || '',

  // Models
  embeddingModel: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
  chatModel: process.env.CHAT_MODEL || 'gpt-4o-mini',

  // STT provider
  sttProvider: (process.env.STT_PROVIDER || 'whisper_fallback') as 'deepgram' | 'azure' | 'whisper_fallback',
  deepgramApiKey: process.env.DEEPGRAM_API_KEY || '',
  azureSpeechKey: process.env.AZURE_SPEECH_KEY || '',
  azureSpeechRegion: process.env.AZURE_SPEECH_REGION || '',

  // TTS
  elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || '',
  elevenlabsVoiceId: process.env.ELEVENLABS_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb',

  // Embedding cache path
  embeddingCachePath: path.resolve(__dirname, '../../..', process.env.EMBEDDING_CACHE_PATH || '.cache/embeddings.json'),
};

export function validateConfig() {
  const warnings: string[] = [];

  if (config.llmProvider === 'openai' && !config.openaiApiKey) {
    warnings.push('OPENAI_API_KEY not set - LLM and embeddings will not work');
  }
  if (config.llmProvider === 'azure' && !config.azureOpenaiApiKey) {
    warnings.push('AZURE_OPENAI_API_KEY not set');
  }
  if (!config.elevenlabsApiKey) {
    warnings.push('ELEVENLABS_API_KEY not set - TTS disabled, will use text-only mode');
  }
  if (config.sttProvider === 'deepgram' && !config.deepgramApiKey) {
    warnings.push('DEEPGRAM_API_KEY not set - falling back to whisper/text input');
  }

  for (const w of warnings) {
    console.warn(`[config] ⚠ ${w}`);
  }

  return warnings;
}
