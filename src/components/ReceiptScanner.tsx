'use client'

import { useEffect, useRef, useState } from 'react'
import { parseBestReceipt, type ScannedItem } from '@/lib/receipt-parser'
import type { Worker } from 'tesseract.js'

type ReviewItem = ScannedItem & { selected: boolean }
type Props = {
  onImport: (items: ScannedItem[], replace: boolean) => void
  existingItemCount: number
}

function ScanIcon({ camera = false }: { camera?: boolean }) {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {camera ? (
        <>
          <path d="M4 6h4l2-3h4l2 3h4v14H4V6Z" />
          <circle cx="12" cy="12" r="4" />
        </>
      ) : (
        <>
          <path d="M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4M3 12h18M8 7h8m-8 9h8" />
        </>
      )}
    </svg>
  )
}

export default function ReceiptScanner({ onImport, existingItemCount }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const workerRef = useRef<Worker | null>(null)
  const requestRef = useRef(0)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [filename, setFilename] = useState('')
  const [review, setReview] = useState<ReviewItem[] | null>(null)
  const [replace, setReplace] = useState(false)
  const [rawText, setRawText] = useState('')
  useEffect(
    () => () => {
      requestRef.current++
      void workerRef.current?.terminate()
      workerRef.current = null
    },
    [],
  )

  const cancel = () => {
    requestRef.current++
    void workerRef.current?.terminate()
    workerRef.current = null
    setBusy(false)
    setStatus('')
  }
  const scan = async (file: File | undefined) => {
    if (!file || busy) return
    setError('')
    setRawText('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Gunakan foto JPG, PNG, atau WebP. Untuk HEIC, ubah dulu ke JPG, ya.')
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('Foto maksimal 15 MB. Coba foto ulang atau perkecil ukurannya.')
      return
    }
    const requestId = ++requestRef.current
    setBusy(true)
    setProgress(0)
    setReview(null)
    setFilename(file.name)
    setStatus('Menyiapkan pemindai…')
    let worker: Worker | null = null
    let recognitionPass = 0
    try {
      const { createWorker, PSM } = await import('tesseract.js')
      if (requestId !== requestRef.current) return
      worker = await createWorker('eng', 1, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/tesseract-core-lstm.wasm.js',
        langPath: '/ocr',
        workerBlobURL: false,
        logger: (message) => {
          if (requestId !== requestRef.current) return
          if (message.status === 'recognizing text') {
            setStatus(
              recognitionPass === 0
                ? 'Membaca susunan struk…'
                : 'Memeriksa ulang baris struk…',
            )
            const start = recognitionPass === 0 ? 25 : 62
            const range = recognitionPass === 0 ? 37 : 38
            setProgress(start + Math.round(message.progress * range))
          } else {
            setStatus('Menyiapkan pemindai… Pertama kali agak lebih lama.')
            setProgress((previous) => Math.min(24, previous + 2))
          }
        },
      })
      if (requestId !== requestRef.current) {
        await worker.terminate()
        return
      }
      workerRef.current = worker
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
        preserve_interword_spaces: '1',
      })
      // Decode and resize locally, limiting mobile memory while retaining legible text.
      const bitmap = await createImageBitmap(file)
      const scale = Math.min(1.5, 2200 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        bitmap.close()
        throw new Error('Image decoding unavailable')
      }
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.filter = 'grayscale(1) contrast(1.2)'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      const firstPass = await worker.recognize(canvas)
      if (requestId !== requestRef.current) return
      recognitionPass = 1
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
      const secondPass = await worker.recognize(canvas)
      if (requestId !== requestRef.current) return
      const { text, items: detected } = parseBestReceipt(
        firstPass.data.text,
        secondPass.data.text,
      )
      setRawText(text)
      if (!detected.length) {
        setError(
          'Menu belum terbaca. Foto struk dari atas, pastikan terang dan semua harga terlihat. Kamu juga bisa isi menu manual di bawah.',
        )
      } else {
        setReview(detected.map((item) => ({ ...item, selected: true })))
        setReplace(false)
      }
    } catch {
      if (requestId === requestRef.current)
        setError(
          'Struk belum bisa dipindai. Coba foto yang lebih jelas, pastikan koneksi aktif untuk memuat pemindai, atau isi menu manual.',
        )
    } finally {
      if (worker) await worker.terminate().catch(() => {})
      if (requestId === requestRef.current) {
        workerRef.current = null
        setBusy(false)
      }
    }
  }
  const selected = (review ?? []).filter((item) => item.selected)
  const valid =
    selected.length > 0 &&
    selected.every(
      (item) =>
        item.name.trim() &&
        item.qty >= 1 &&
        item.qty <= 99 &&
        Number.isInteger(item.qty) &&
        item.price > 0 &&
        item.price <= 100_000_000,
    )
  const update = (index: number, values: Partial<ReviewItem>) =>
    setReview(
      (previous) =>
        previous?.map((item, i) => (i === index ? { ...item, ...values } : item)) ?? null,
    )

  return (
    <section
      id="scan"
      className="rounded-[20px] border border-[#cfdff6] bg-[#edf4ff] p-5 sm:p-6"
      aria-labelledby="scan-heading"
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#d8e5f8] bg-white text-[#4675c4]">
          <ScanIcon />
        </span>
        <div>
          <span className="text-[10px] font-bold tracking-[1.6px] text-[#4c70a6]">
            CARA CEPAT PATUNGAN
          </span>
          <h2
            id="scan-heading"
            className="mt-1 text-lg font-bold leading-snug tracking-[-.4px] text-[#253d61]"
          >
            Foto struknya. Nggak perlu ketik.
          </h2>
        </div>
      </div>
      <p className="mb-5 text-sm leading-relaxed text-[#506581]">
        Menu dan harga terisi otomatis. Tinggal cek, lalu pilih siapa yang pesan apa.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Pilih foto struk"
        onChange={(e) => {
          void scan(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="sr-only"
        aria-label="Ambil foto struk"
        onChange={(e) => {
          void scan(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {!busy && !review && (
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#4475c7] px-4 text-sm font-semibold text-white hover:bg-[#3866b2]"
          >
            <ScanIcon camera />
            Foto struk
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-[#c4d5ed] bg-white px-4 text-sm font-semibold text-[#3a5f96] hover:bg-[#f9fbff]"
          >
            Pilih dari galeri
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M12 16V4m-4 4 4-4 4 4M4 16v5h16v-5" />
            </svg>
          </button>
        </div>
      )}
      {busy && (
        <div
          className="rounded-xl border border-[#d8e4f7] bg-white p-4"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-3">
            <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-[#d7e3f7] border-t-[#5483d6]" />
            <p className="flex-1 text-sm font-medium text-[#3a567f]">{status}</p>
            <span className="font-mono text-xs text-[#57749e]">{progress}%</span>
          </div>
          <progress
            max={100}
            value={progress}
            className="mt-4 h-1.5 w-full overflow-hidden rounded-full accent-[#5483d6]"
            aria-label="Progres scan struk"
          />
          <button
            onClick={cancel}
            className="mt-2 min-h-11 text-sm font-semibold text-[#637795] underline underline-offset-4"
          >
            Batalkan scan
          </button>
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#ead8b7] bg-[#fff9ef] p-3 text-sm leading-relaxed text-[#805d2b]"
        >
          {error}
        </p>
      )}
      {review && (
        <div className="mt-2">
          <div className="mb-4 rounded-xl border border-[#c9e4d7] bg-[#f1fbf5] p-3.5">
            <h3 className="text-sm font-bold text-[#38634e]">
              {review.length} menu terbaca. Cek dulu, ya!
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#4e715e]">
              Hasil scan bisa keliru. Edit nama, jumlah, dan harga satuan sebelum ditambahkan.
            </p>
            <p className="mt-2 truncate text-[11px] text-[#5b7666]">{filename}</p>
          </div>
          <div className="space-y-3">
            {review.map((item, index) => (
              <div key={index} className="rounded-xl border border-[#dce5f3] bg-white p-3.5">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={item.selected}
                    onChange={(e) => update(index, { selected: e.target.checked })}
                    aria-label={`Sertakan menu ${index + 1}`}
                    className="!size-6 shrink-0 accent-[#5483d6]"
                  />
                  <label className="!text-xs !text-[#526580] flex-1">
                    Nama menu
                    <input
                      value={item.name}
                      maxLength={100}
                      onChange={(e) => update(index, { name: e.target.value })}
                      className="!h-12 !text-base"
                    />
                  </label>
                </div>
                <div className="mt-3 grid grid-cols-[72px_1fr] gap-3 pl-9">
                  <label className="!text-xs !text-[#526580]">
                    Jumlah
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="99"
                      value={item.qty || ''}
                      onChange={(e) => update(index, { qty: Number(e.target.value) })}
                      className="!h-12 !text-base"
                    />
                  </label>
                  <label className="!text-xs !text-[#526580]">
                    Harga satuan (Rp)
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="100000000"
                      value={item.price || ''}
                      onChange={(e) => update(index, { price: Number(e.target.value) })}
                      className="!h-12 !font-mono !text-base"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
          {existingItemCount > 0 && (
            <label className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#d4e0f1] bg-white p-3 !text-sm !font-medium !text-[#3f5779]">
              <input
                type="checkbox"
                checked={replace}
                onChange={(e) => setReplace(e.target.checked)}
                className="!size-5 shrink-0 accent-[#5483d6]"
              />
              <span>
                Ganti {existingItemCount} menu lama dengan hasil scan
                <small className="mt-1 block text-xs font-normal text-[#637795]">
                  Jika tidak dicentang, menu lama tetap ada.
                </small>
              </span>
            </label>
          )}
          <p className="mt-4 text-xs leading-relaxed text-[#52698b]">
            Pajak, service, dan diskon tidak diimpor. Cek di langkah 04 agar hitungannya pas.
            Pilihan teman di menu baru dimulai kosong.
          </p>
          {!valid && (
            <p className="mt-3 text-xs font-medium text-[#8b5d29]">
              Pilih minimal satu menu. Isi nama, jumlah 1–99, dan harga lebih dari Rp0.
            </p>
          )}
          <button
            disabled={!valid}
            onClick={() => {
              onImport(
                selected.map(({ name, qty, price }) => ({ name: name.trim(), qty, price })),
                replace,
              )
              setReview(null)
              setRawText('')
            }}
            className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#4475c7] px-4 text-sm font-bold text-white hover:bg-[#3866b2] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Tambahkan {selected.length} menu & pilih teman
          </button>
          <button
            onClick={() => {
              setReview(null)
              setRawText('')
              setError('')
            }}
            className="mt-1 min-h-12 w-full text-sm font-semibold text-[#50688d]"
          >
            Batal / gunakan foto lain
          </button>
        </div>
      )}
      {rawText && (
        <details className="mt-3 text-xs text-[#52698b]">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">
            Lihat teks asli hasil scan
          </summary>
          <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white p-3 font-mono text-xs leading-relaxed">
            {rawText}
          </pre>
        </details>
      )}
      <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] leading-relaxed text-[#536d91]">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          className="shrink-0"
          aria-hidden="true"
        >
          <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
          <path d="m8 12 3 3 5-6" />
        </svg>
        Foto diproses di perangkatmu, tidak disimpan di server.
      </p>
    </section>
  )
}
