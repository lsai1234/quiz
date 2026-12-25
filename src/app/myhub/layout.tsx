import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '../hub.css'

/**
 * The hub can go on a phone's Home Screen as its own app, which is also what
 * lets an iPhone show the reminders someone turns on (`lib/push/members`).
 */
export const metadata: Metadata = {
  manifest: '/myhub.webmanifest',
  appleWebApp: { capable: true, title: 'getCHRGD', statusBarStyle: 'black' },
}

/** The member hub's own look, on its pages only (`hub.css`). */
export default function MyHubLayout({ children }: { children: ReactNode }) {
  return children
}
