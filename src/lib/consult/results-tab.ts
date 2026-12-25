/**
 * The consult whose results this tab is showing.
 *
 * Set when the consult hands off, cleared when the visitor starts something
 * else. Tab-scoped, like the consult's own "this tab was running it" marker
 * (`persist.ts`): a refresh on the results page reopens them, a new tab the
 * next day does not.
 *
 * Its own tiny module, with no imports, so the home page can ask "is there a
 * consult's results page to rebuild?" without loading any of the consult's
 * code; `results.ts` does the rebuilding, loaded only when the answer is yes.
 */

export const RESULTS_SESSION_KEY = 'chrgd-consult-results'

/** This tab is showing the Quick quiz's results: its box is in the quiz store. */
const QUIZ_RESULTS_KEY = 'chrgd-quiz-results'

function tab(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

export function markResultsOpen(consultId: string): void {
  try {
    tab()?.setItem(RESULTS_SESSION_KEY, consultId)
  } catch {
    // Storage unavailable: a reload lands on the hero, as it did before.
  }
}

export function clearResultsOpen(): void {
  try {
    tab()?.removeItem(RESULTS_SESSION_KEY)
    tab()?.removeItem(QUIZ_RESULTS_KEY)
  } catch {
    // Nothing to do.
  }
}

/** The consult id this tab's results page belongs to, or null. */
export function resultsOpenFor(): string | null {
  try {
    return tab()?.getItem(RESULTS_SESSION_KEY) ?? null
  } catch {
    return null
  }
}

export function markQuizResultsOpen(): void {
  try {
    tab()?.setItem(QUIZ_RESULTS_KEY, '1')
  } catch {
    // As above.
  }
}

export function quizResultsOpen(): boolean {
  try {
    return tab()?.getItem(QUIZ_RESULTS_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * "Change my answers" on the results page, for a customer: the home page
 * reopens the consult on its review. A plain hash so a click fires
 * `hashchange` on the page that is already open.
 */
export const CHANGE_ANSWERS_HASH = '#change-answers'

/** Where "Change my answers" goes for a consult: here where the home page offers one, the founders' /quizv2 where it doesn't. */
export function changeConsultAnswersHref(heroOffer: string): string {
  return heroOffer === 'quiz-only' ? '/quizv2?review=1' : CHANGE_ANSWERS_HASH
}
