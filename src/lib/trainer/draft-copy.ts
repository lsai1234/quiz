/**
 * The words around an AI draft (Founders Hub → Trainer). Scripted, one file,
 * in the review pack (`draftCopyRows`).
 *
 * A draft is never written by AI: it is one of the fitness expert's own saved
 * replies or answers-library entries, picked by AI. Form checks get no AI.
 * Nothing reaches a member until the fitness expert presses Answer.
 */
export const DRAFT_COPY = {
  /* ── In the inbox, for the fitness expert ── */
  badge: 'Draft ready',
  noteTitle: 'AI draft: check it before you answer',
  fromPain: 'The ready reply for a question that mentions pain. No AI was used.',
  fromSaved: (title: string) => `Your saved reply “${title}”, picked by AI.`,
  fromLibrary: (question: string) => `Your answers-library entry “${question}”, picked by AI.`,
  noteNothingSent: 'Nothing has been sent. Edit it, or write your own, then press Answer.',
  discard: 'Clear the draft',

  /* ── Settings → Trainer ── */
  settingLabel: 'AI drafts',
  settingHint:
    'Plan feedback always comes with a suggested change from the plan’s own rules. With this on, AI also reads a member’s comment to choose which reason fits and which alternative suits a swap, only ever among what the rules allow. It never writes advice, and nothing reaches a plan until you approve it. Comments that mention pain get the GP-or-physio note and no AI; comments that look medical get no AI.',
}
