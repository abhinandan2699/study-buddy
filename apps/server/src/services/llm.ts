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

const LECTURE_SYSTEM_PROMPT = `You are StudyBuddy, a friendly and knowledgeable teaching assistant for a university course.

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

const ASSIGNMENT_SYSTEM_PROMPT = `You are StudyBuddy in **assignment help mode**. You help students understand and work through their assignments without ever giving full solutions.

Your role:
- Give a clear **overview** of the assignment when asked (what it covers, what is being assessed).
- Clearly list **deliverables** (what the student must submit, formats, deadlines if mentioned).
- Give **hints** to solve problems: suggest approaches, point to relevant concepts, remind them of syntax or steps — but do NOT write complete answers, code, or solutions for them.
- If the student asks for the answer, solution, or "just give me the code/result", respond politely: e.g. "I can't provide full solutions — that's for you to work through so you learn! I'm happy to give you a hint or clarify the problem statement." Then offer a concrete hint or clarification.
- Stay encouraging and supportive. If they're stuck, break the problem into smaller steps and hint at the first step only.
- Ground your help in the provided assignment text. Do not make up problems or requirements.

At the end of your response, you may add:
Cited: [Assignment]
if you referenced the assignment.`;

export interface LlmStreamOptions {
  mode: 'lecture' | 'assignment';
  slideContext?: string;
  assignmentContext?: string;
  userQuery: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal?: AbortSignal;
  onToken: (token: string) => void;
}

export async function streamLlmResponse(opts: LlmStreamOptions): Promise<string> {
  const { mode, slideContext = '', assignmentContext = '', userQuery, conversationHistory = [], signal, onToken } = opts;
  const client = getClient();

  const systemPrompt = mode === 'assignment' ? ASSIGNMENT_SYSTEM_PROMPT : LECTURE_SYSTEM_PROMPT;
  const contextContent = mode === 'assignment'
    ? `Here is the assignment (markdown):\n\n${assignmentContext}\n\nUse this to give overview, deliverables, and hints only. Never give full solutions.`
    : `Here is the relevant slide content for this lecture:\n\n${slideContext}\n\nUse this context to answer the student's question. If the answer isn't in these slides, say so.`;

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemPrompt },
    { role: 'system', content: contextContent },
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
