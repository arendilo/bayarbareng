import React from 'react'
import type { Metadata } from 'next'
import './styles.css'
import './mobile-improvements.css'

const title = 'BayarBareng — Split Bill Tanpa Drama'
const description =
  'Foto struk, pilih teman, dan bagi tagihan dengan adil. Kalkulator patungan rupiah tanpa ribet.'

export const metadata: Metadata = {
  title,
  description,
  icons: { icon: '/favicon1.svg' },
  openGraph: { title, description },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#f7f9fc] text-[#1e293b] antialiased">
        <div id="root" tabIndex={-1}>
          {children}
        </div>
      </body>
    </html>
  )
}
