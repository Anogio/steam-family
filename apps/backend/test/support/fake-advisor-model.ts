import { convertArrayToReadableStream, MockLanguageModelV4 } from 'ai/test';

type StreamResult = Awaited<ReturnType<MockLanguageModelV4['doStream']>>;
type StreamPart = StreamResult['stream'] extends ReadableStream<infer Part> ? Part : never;
type Step = string | { tool: string; input: unknown }[] | Error;

/** Answers with what the test scripted, one step per request. */
export class FakeAdvisorModel {
  private steps: Step[] = [];
  readonly model = new MockLanguageModelV4({ doStream: async () => this.next() });

  reset(): void {
    this.steps = [];
    this.model.doStreamCalls.length = 0;
  }

  says(...steps: Step[]): void {
    this.steps.push(...steps);
  }

  get requests() {
    return this.model.doStreamCalls;
  }

  /** What the tools returned before a request to the model, in order. */
  // biome-ignore lint/suspicious/noExplicitAny: test assertions read arbitrary JSON
  toolResults(request = this.requests.at(-1)): any[] {
    return (request?.prompt ?? []).flatMap((message) =>
      message.role === 'tool'
        ? message.content.flatMap((part) =>
            part.type === 'tool-result' && 'value' in part.output ? [part.output.value] : [],
          )
        : [],
    );
  }

  private next(): StreamResult {
    const step = this.steps.shift() ?? 'Nothing to add.';
    if (step instanceof Error) throw step;
    const isText = typeof step === 'string';
    const content: StreamPart[] = isText
      ? [
          { type: 'text-start', id: '1' },
          { type: 'text-delta', id: '1', delta: step },
          { type: 'text-end', id: '1' },
        ]
      : step.map(({ tool, input }, index) => ({
          type: 'tool-call',
          toolCallId: `call-${this.requests.length}-${index}`,
          toolName: tool,
          input: JSON.stringify(input),
        }));
    return {
      stream: convertArrayToReadableStream<StreamPart>([
        ...content,
        {
          type: 'finish',
          finishReason: { unified: isText ? 'stop' : 'tool-calls', raw: undefined },
          usage: {
            inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 1, text: 1, reasoning: 0 },
          },
        },
      ]),
    };
  }
}
