import { send, type AccountResult } from './account'
import type { FeedbackBody } from '../feedback/draft'

/**
 * Sends a message to the library's owner (007). Through `send`, never `fetch`
 * directly: it adds the antiforgery header, and renews a token the API refused
 * and tries once more, which is what keeps a message from being lost when the
 * visitor signed in on another tab after this page loaded (FR-029).
 *
 * The path is relative, so the dev server's proxy applies.
 */
export function sendFeedback(body: FeedbackBody): Promise<AccountResult<void>> {
  return send<void>('/api/feedback', 'POST', body)
}
