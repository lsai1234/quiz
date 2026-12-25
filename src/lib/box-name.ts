/**
 * What someone's stack is called, everywhere it has a name: the results page,
 * the receipt, the guide and Stripe. Just whose box it is. Names that sounded
 * like a promise ("Fat Loss Protocol") are gone.
 */
export function boxName(name: string | null | undefined): string {
  const first = (name ?? '').trim().split(/\s+/)[0]
  return first ? `${first[0].toUpperCase()}${first.slice(1)}’s box` : 'Your box'
}

/** On a shared picture or link it's them speaking, with no name on it. */
export const SHARED_BOX_NAME = 'My box'
