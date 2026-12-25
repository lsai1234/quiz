import type { Metadata } from 'next'
import { StackPage } from '@/components/hub/home/StackPage'

export const metadata: Metadata = { title: 'Your stack', robots: { index: false } }

export default function Stack() {
  return <StackPage />
}
