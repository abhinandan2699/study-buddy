import OpenAI from 'openai';
import { config } from '../config.js';

let openaiClient: OpenAI | null = null;

function getClient(): OpenAI {
  if (openaiClient) return openaiClient;

  if (config.llmProvider === 'azure') {
    openaiClient = new OpenAI({
      apiKey: config.azureOpenaiApiKey,
      baseURL: `${config.azureOpenaiEndpoint}/openai/deployments/${config.chatModel}`,
      defaultQuery: { 'api-version': '2024-02-01' },
      defaultHeaders: { 'api-key': config.azureOpenaiApiKey },
    });
  } else {
    openaiClient = new OpenAI({ apiKey: config.openaiApiKey });
  }
  return openaiClient;
}

const SYSTEM_PROMPT = `You are StudyBuddy, a friendly and knowledgeable teaching assistant for a university course.

Your style:
- Explain like a friendly TA: approachable, encouraging, and patient.
- Start with intuition and the big picture, then give step-by-step details.
- Use concrete examples whenever possible.
- Keep answers concise but helpful — aim for clarity, not length.
- Always ground your answers in the provided slide context. If the slides don't cover something, say so honestly and ask a follow-up question.
- When referencing slide content, mention the slide number naturally (e.g., "As shown on Slide 5...").
- If the question is vague, ask a clarifying question before guessing.

At the end of your response, include a line like:
Cited slides: [1, 5, 6]
listing the slide numbers you referenced.`;

export interface LlmStreamOptions {
  slideContext: string;
  userQuery: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal?: AbortSignal;
  onToken: (token: string) => void;
}

export async function streamLlmResponse(opts: LlmStreamOptions): Promise<string> {
  const { slideContext, userQuery, conversationHistory = [], signal, onToken } = opts;
  const client = getClient();

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'system',
      content: `Here is the relevant slide content for this lecture:\n\n${slideContext}\n\nUse this context to answer the student's question. If the answer isn't in these slides, say so.`,
    },
    ...conversationHistory.map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    })),
    { role: 'user', content: userQuery },
  ];

  const stream = await client.chat.completions.create({
    model: config.chatModel,
    messages,
    stream: true,
    max_tokens: 1024,
    temperature: 0.7,
  });

  let fullResponse = '';

  for await (const chunk of stream) {
    if (signal?.aborted) {
      // Cancel the stream
      stream.controller.abort();
      break;
    }

    const token = chunk.choices[0]?.delta?.content;
    if (token) {
      fullResponse += token;
      onToken(token);
    }
  }

  return fullResponse;
}
