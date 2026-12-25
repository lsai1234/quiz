import { useQuizStore } from '@/lib/store'

/**
 * The end of the Quick quiz: their box, from the answers in the store. Loaded
 * and run while the "building" screen shows; `stackReady` says it's done, with
 * or without a stack (the results page says so itself when there is none).
 */
export async function buildQuickBox(): Promise<void> {
  const store = useQuizStore.getState()
  const { answers } = store
  store.setStackReady(false)
  try {
    const [{ buildStackBlueprint }, { personaliseBlueprint }, { levelForStackPreference }, { loadCatalogue }] = await Promise.all([
      import('@/lib/stack-blueprint'),
      import('@/lib/stack-blueprint/personalise'),
      import('@/lib/stack-blueprint/pricing'),
      import('@/lib/catalogue/load'),
    ])
    // Awaited, never read from whatever is in the store: the results page looks
    // every chosen product back up in this same catalogue.
    const { products } = await loadCatalogue()
    const base = buildStackBlueprint(answers, products)
    const blueprint = await personaliseBlueprint(answers, base, products)
    store.setStackLevel(levelForStackPreference(answers.stackPreference))
    store.setStackBlueprint(blueprint)
  } catch (err) {
    console.error('[quick quiz] could not build the box:', err)
  } finally {
    useQuizStore.getState().setStackReady(true)
  }
}
