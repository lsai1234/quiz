import type { Metadata } from 'next'
import { HubWelcome } from '@/components/hub/welcome/HubWelcome'

export const metadata: Metadata = { title: 'Set up your hub', robots: { index: false } }

export default function Welcome() {
  return <HubWelcome />
}
