/**
 * Sending a bug report or a suggestion to the relay (tools/feedback-relay), which makes it an issue. Only the text and
 * what says which app and phone it came from are sent; nothing from the log.
 */

/** The relay's address. Empty until it is deployed, and the app then offers no feedback. */
export const FEEDBACK_URL: string = '';

export const MAX_FEEDBACK = 4000;

export type FeedbackKind = 'bug' | 'idea';

export interface About {
  readonly app?: string;
  readonly update?: string;
  readonly system?: string;
  readonly model?: string;
  readonly language?: string;
}

export type SendResult = 'sent' | 'tooMany' | 'failed';

export async function sendFeedback(report: { kind: FeedbackKind; text: string; about: About }, url: string = FEEDBACK_URL, send: typeof fetch = fetch): Promise<SendResult> {
  try {
    const response = await send(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) });
    return response.ok ? 'sent' : response.status === 429 ? 'tooMany' : 'failed';
  } catch {
    return 'failed'; // no network
  }
}
