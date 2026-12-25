import type { Metadata } from 'next'
import { YouPage } from '@/components/hub/home/YouPage'

export const metadata: Metadata = { title: 'You', robots: { index: false } }

export default function You() {
  return <YouPage />
}
