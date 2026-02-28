import OpenAI from 'openai';
import type { ChatCompletionTool, ChatCompletionMessageParam } from 'openai/resources/chat/completions';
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

You have access to tools to search lecture slides, list courses, get full slide content, and generate quizzes.
Use these tools to find the right information before answering.

When you call generateQuiz and receive quiz questions, you MUST format every single question in your response as nicely formatted markdown. Use this format:
## Quiz: [Topic]

**Question 1:** [question text]
- A) [option]
- B) [option]
- C) [option]
- D) [option]

**Answer:** [correct letter and brief explanation]

Include ALL questions — never summarize or skip any. The student needs to see every question to study from.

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

// ═══════════════════════════════════════════════════════
// Tool definitions for Azure OpenAI function calling
// ═══════════════════════════════════════════════════════

const TOOLS: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'listCourses',
      description: 'List all available courses and their lectures with slide counts. Use this to discover what content is available.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'searchSlides',
      description: 'Search lecture slides using semantic vector search. Returns the most relevant slides for a given query.',
      parameters: {
        type: 'object',
        properties: {
          courseId: { type: 'string', description: 'Course ID (e.g. CPSC1020)' },
          lectureId: { type: 'string', description: 'Lecture ID (e.g. Lecture01)' },
          query: { type: 'string', description: 'The search query' },
        },
        required: ['courseId', 'lectureId', 'query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'getSlides',
      description: 'Get the full content of every slide in a lecture. Use when the student wants to review an entire lecture.',
      parameters: {
        type: 'object',
        properties: {
          courseId: { type: 'string', description: 'Course ID (e.g. CPSC1020)' },
          lectureId: { type: 'string', description: 'Lecture ID (e.g. Lecture01)' },
        },
        required: ['courseId', 'lectureId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generateQuiz',
      description: 'Generate multiple-choice quiz questions from lecture slides to test student understanding.',
      parameters: {
        type: 'object',
        properties: {
          courseId: { type: 'string', description: 'Course ID (e.g. CPSC1020)' },
          lectureId: { type: 'string', description: 'Lecture ID (e.g. Lecture01)' },
          numQuestions: { type: 'integer', description: 'Number of quiz questions (1-10)', default: 3 },
        },
        required: ['courseId', 'lectureId'],
      },
    },
  },
];

// Tool executor type — session.ts will provide the actual implementations
export interface ToolExecutors {
  listCourses: () => any;
  searchSlides: (args: { courseId: string; lectureId: string; query: string }) => Promise<any>;
  getSlides: (args: { courseId: string; lectureId: string }) => any;
  generateQuiz: (args: { courseId: string; lectureId: string; numQuestions?: number }) => Promise<any>;
}

// ═══════════════════════════════════════════════════════
// Simple (non-agent) streaming — used by assignment mode
// and generateQuiz tool internally
// ═══════════════════════════════════════════════════════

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

  const messages: ChatCompletionMessageParam[] = [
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

// ═══════════════════════════════════════════════════════
// Agent-style function calling — LLM picks tools, we
// execute them, feed results back, then LLM streams answer
// ═══════════════════════════════════════════════════════

export interface AgentStreamOptions {
  userQuery: string;
  courseId: string;
  lectureId: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  tools: ToolExecutors;
  signal?: AbortSignal;
  onToken: (token: string) => void;
  onToolCall?: (name: string, args: any) => void;
  onToolResult?: (name: string, result: any) => void;
}

export async function agentStreamResponse(opts: AgentStreamOptions): Promise<{ response: string; citations: any[] }> {
  const {
    userQuery, courseId, lectureId,
    conversationHistory = [], tools, signal,
    onToken, onToolCall, onToolResult,
  } = opts;
  const client = getClient();

  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: LECTURE_SYSTEM_PROMPT },
    {
      role: 'system',
      content: `The student is currently studying course "${courseId}", lecture "${lectureId}". Use the tools to search this lecture's slides before answering.`,
    },
    ...conversationHistory.map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    })),
    { role: 'user', content: userQuery },
  ];

  let citations: any[] = [];
  const MAX_TOOL_ROUNDS = 5;

  // Agent loop: LLM may request tool calls multiple times
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    if (signal?.aborted) return { response: '', citations };

    // Non-streaming call to check for tool calls
    const response = await client.chat.completions.create({
      model: config.chatModel,
      messages,
      tools: TOOLS,
      tool_choice: round === 0 ? 'auto' : 'auto',
      max_tokens: 1024,
      temperature: 0.7,
    });

    if (signal?.aborted) return { response: '', citations };

    const choice = response.choices[0];

    // If LLM wants to call tools
    if (choice.finish_reason === 'tool_calls' || choice.message.tool_calls?.length) {
      // Add assistant message with tool calls to history
      messages.push(choice.message);

      for (const toolCall of choice.message.tool_calls || []) {
        const fnName = toolCall.function.name;
        const fnArgs = JSON.parse(toolCall.function.arguments || '{}');

        console.log(`[agent] Tool call: ${fnName}(${JSON.stringify(fnArgs)})`);
        onToolCall?.(fnName, fnArgs);

        let result: any;
        try {
          switch (fnName) {
            case 'listCourses':
              result = tools.listCourses();
              break;
            case 'searchSlides':
              result = await tools.searchSlides(fnArgs);
              // Capture citations from search results
              if (result?.citations) {
                citations = result.citations;
              }
              break;
            case 'getSlides':
              result = tools.getSlides(fnArgs);
              break;
            case 'generateQuiz':
              result = await tools.generateQuiz(fnArgs);
              break;
            default:
              result = { error: `Unknown tool: ${fnName}` };
          }
        } catch (err: any) {
          result = { error: err.message };
        }

        console.log(`[agent] Tool result: ${fnName} → ${JSON.stringify(result).slice(0, 200)}...`);
        onToolResult?.(fnName, result);

        // Add tool result to messages
        messages.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: JSON.stringify(result),
        });
      }

      // Continue loop — LLM will see tool results and either call more tools or respond
      continue;
    }

    // No tool calls — LLM is ready to give final answer. Stream it.
    // We need to re-do this call with streaming enabled
    const finalStream = await client.chat.completions.create({
      model: config.chatModel,
      messages,
      stream: true,
      max_tokens: 1024,
      temperature: 0.7,
    });

    let fullResponse = '';
    for await (const chunk of finalStream) {
      if (signal?.aborted) {
        finalStream.controller.abort();
        break;
      }
      const token = chunk.choices[0]?.delta?.content;
      if (token) {
        fullResponse += token;
        onToken(token);
      }
    }

    return { response: fullResponse, citations };
  }

  // If we exhausted tool rounds, stream whatever the LLM says
  return { response: '[Agent reached max tool rounds]', citations };
}
