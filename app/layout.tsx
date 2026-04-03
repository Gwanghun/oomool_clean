import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '청소 당번 뽑기',
  description: '사다리타기로 공정하게 청소 구역을 배정해요',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full">
      <body className="h-full flex flex-col">{children}</body>
    </html>
  )
}
