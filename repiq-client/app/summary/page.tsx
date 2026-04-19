'use client'
import Link from 'next/link'

export default function SummaryPage() {
  return (
    <main className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center gap-4">
      <p className="text-2xl font-bold">Summary coming soon</p>
      <Link href="/" className="text-emerald-400 underline">Back</Link>
    </main>
  )
}