import { redirect } from 'next/navigation'
import { HubPage } from '@/components/hub/HubPage'

/** What the plan's controls open from an email's link: on the Stack tab now. */
const ON_STACK = ['change', 'add', 'billing'] as const

export default async function Hub({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams
  if (ON_STACK.some((k) => q[k] !== undefined)) {
    const keep = new URLSearchParams()
    for (const [k, v] of Object.entries(q)) if (typeof v === 'string') keep.set(k, v)
    redirect(`/myhub/stack?${keep}`)
  }
  return <HubPage />
}
