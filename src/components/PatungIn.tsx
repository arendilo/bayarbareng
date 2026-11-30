'use client'

import { useEffect, useMemo, useState } from 'react'
import ReceiptScanner from './ReceiptScanner'
import type { ScannedItem } from '@/lib/receipt-parser'

type Friend = { id: number; name: string }
type Item = { id: number; name: string; qty: number; price: number; people: number[] }
type Bill = {
  title: string
  bank: string
  account: string
  owner: string
  friends: Friend[]
  items: Item[]
  tax: number
  service: number
  discount: number
}
const empty: Bill = {
  title: '',
  bank: 'BCA',
  account: '',
  owner: '',
  friends: [],
  items: [],
  tax: 10,
  service: 5,
  discount: 0,
}
const money = (value: number) => 'Rp' + Math.round(value).toLocaleString('id-ID')
function Icon({ name, size = 18, ...props }: { name: string; size?: number; className?: string }) {
  const paths: Record<string, React.ReactNode> = {
    plus: <path d="M12 5v14M5 12h14" />,
    reset: (
      <>
        <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" />
      </>
    ),
    link: (
      <>
        <path
          d="m10 13 4-4m-6 6-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 3 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"
          transform="translate(1 1)"
        />
      </>
    ),
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    down: (
      <>
        <path d="M12 3v12m-4-4 4 4 4-4M5 16v5h14v-5" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6" />
      </>
    ),
    receipt: (
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 7h6M9 11h6m-6 4h3" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" />
      </>
    ),
    shield: (
      <>
        <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    chat: (
      <>
        <path d="M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11.5Z" />
        <path d="M8 8c0 4 4 8 8 8l1-3-3-1-1 1-2-2 1-1-1-3-3 1Z" />
      </>
    ),
    close: <path d="m6 6 12 12M6 18 18 6" />,
    coffee: (
      <>
        <path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm13 1h2a3 3 0 0 1 0 6h-2M7 3v3m4-3v3m4-3v3M2 22h18" />
      </>
    ),
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {paths[name] || paths.receipt}
    </svg>
  )
}
function initialBill() {
  try {
    if (location.hash.startsWith('#bill=')) {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(6)))))
      if (
        Array.isArray(parsed.friends) &&
        Array.isArray(parsed.items) &&
        typeof parsed.tax === 'number'
      )
        return parsed as Bill
    }
  } catch {
    /* Invalid shared links fall back to an empty bill. */
  }
  return structuredClone(empty)
}
function Ribbon({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`ribbon ${className}`}
      viewBox="0 0 1200 400"
      preserveAspectRatio="none"
      fill="none"
    >
      <path d="M-50 360C130 110 180 490 410 280S580-50 760 100s250 210 500-50" />
      <path d="M-50 376C130 126 180 506 410 296S580-34 760 116s250 210 500-50" />
    </svg>
  )
}
function App() {
  const [bill, setBill] = useState<Bill>(() => structuredClone(empty))
  useEffect(() => {
    setBill(initialBill())
  }, [])
  const [friendName, setFriendName] = useState('')
  const [toast, setToast] = useState('')
  const [resetOpen, setResetOpen] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const set = <K extends keyof Bill>(key: K, value: Bill[K]) =>
    setBill((prev) => ({ ...prev, [key]: value }))
  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }
  const totals = useMemo(() => {
    const subtotal = bill.items.reduce((sum, item) => sum + item.qty * item.price, 0)
    const tax = (subtotal * bill.tax) / 100
    const service = (subtotal * bill.service) / 100
    const discount = Math.min(bill.discount, subtotal + tax + service)
    const total = subtotal + tax + service - discount
    const people = bill.friends.map((friend) => {
      const base = bill.items.reduce(
        (sum, item) =>
          sum +
          (item.people.includes(friend.id) && item.people.length
            ? (item.price * item.qty) / item.people.length
            : 0),
        0,
      )
      const ratio = subtotal ? base / subtotal : 0
      return {
        ...friend,
        base,
        tax: tax * ratio,
        service: service * ratio,
        discount: discount * ratio,
        total: total * ratio,
      }
    })
    // Allocate rounding remainders so individual rupiah amounts add up exactly.
    const allocatedTotal = Math.round(people.reduce((sum, person) => sum + person.total, 0))
    let remainder =
      allocatedTotal - people.reduce((sum, person) => sum + Math.floor(person.total), 0)
    const roundedUp = new Set(
      [...people]
        .sort((a, b) => (b.total % 1) - (a.total % 1))
        .filter(() => remainder-- > 0)
        .map((person) => person.id),
    )
    return {
      subtotal,
      tax,
      service,
      discount,
      total,
      people: people.map((person) => ({
        ...person,
        total: Math.floor(person.total) + (roundedUp.has(person.id) ? 1 : 0),
      })),
    }
  }, [bill])
  const unassigned = bill.items.some((item) => !item.people.length && item.price > 0)
  const addFriend = (event: React.FormEvent) => {
    event.preventDefault()
    if (!friendName.trim()) return
    if (bill.friends.some((f) => f.name.toLowerCase() === friendName.trim().toLowerCase()))
      return notify('Nama teman sudah ada.')
    set('friends', [...bill.friends, { id: Date.now(), name: friendName.trim() }])
    setFriendName('')
  }
  const updateItem = (id: number, values: Partial<Item>) =>
    set(
      'items',
      bill.items.map((item) => (item.id === id ? { ...item, ...values } : item)),
    )
  const importItems = (items: ScannedItem[], replace: boolean) => {
    setBill((previous) => ({
      ...previous,
      items: [
        ...(replace ? [] : previous.items),
        ...items.map((item, index) => ({
          id: Date.now() + index,
          name: item.name,
          qty: item.qty,
          price: item.price,
          people: [],
        })),
      ],
    }))
    notify(`${items.length} menu masuk! Sekarang pilih siapa yang pesan.`)
    document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' })
  }
  const receiptLines = () => [
    'PATUNGIN — SEDIKIT HITUNG, BANYAK CERITA',
    bill.title || 'Patungan kita',
    '--------------------------------',
    ...bill.items.map((i) => `${i.name || 'Menu'} (${i.qty}x)  ${money(i.qty * i.price)}`),
    '--------------------------------',
    `Subtotal: ${money(totals.subtotal)}`,
    `PB1 (${bill.tax}%): ${money(totals.tax)}`,
    `Service (${bill.service}%): ${money(totals.service)}`,
    `Diskon: -${money(totals.discount)}`,
    `TOTAL: ${money(totals.total)}`,
    '',
    'BAGIAN MASING-MASING',
    ...totals.people.map((p) => `${p.name}: ${money(p.total)}`),
    '',
    ...(bill.account
      ? [`Transfer ke ${bill.bank}`, bill.account, `a.n. ${bill.owner || '—'}`]
      : []),
    '',
    'Makasih, teman baik!',
  ]
  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text)
      notify(message)
    } catch {
      notify('Tidak bisa menyalin. Izinkan akses clipboard di browser.')
    }
  }
  const share = () => {
    const url = new URL(location.href)
    url.hash = 'bill=' + btoa(unescape(encodeURIComponent(JSON.stringify(bill))))
    copy(url.toString(), 'Link patungan berhasil disalin!')
  }
  const download = () => {
    const lines = receiptLines()
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = lines.length * 40 + 140
    const ctx = canvas.getContext('2d')
    if (!ctx) return notify('Browser ini belum mendukung download struk.')
    ctx.fillStyle = '#f3f7fd'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#fff'
    ctx.fillRect(25, 25, 850, canvas.height - 50)
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? '#5483d6' : '#1e293b'
      ctx.font = `${i === 0 ? 'bold 23' : '24'}px monospace`
      ctx.fillText(line, 65, 85 + i * 40, 770)
    })
    const a = document.createElement('a')
    a.download = `PatungIn-${bill.title || 'struk'}.png`
    a.href = canvas.toDataURL('image/png')
    a.click()
    notify('Struk siap disimpan. Selamat patungan!')
  }
  return (
    <div className="app-shell">
      <header className="topbar page-width">
        <a href="#" className="brand" aria-label="PatungIn beranda">
          <span className="brand-icon">
            <Icon name="receipt" size={22} />
          </span>
          Patung<span>In</span>
          <span className="brand-dot">.</span>
        </a>
        <nav aria-label="Aksi patungan">
          <button className="nav-button" onClick={() => setResetOpen(true)}>
            <Icon name="reset" size={15} />
            Reset
          </button>
          <span className="nav-divider" />
          <button className="nav-button share-button" onClick={share}>
            <Icon name="link" size={15} />
            Salin Link
          </button>
        </nav>
      </header>

      <main className="page-width">
        <section className="hero">
          <Ribbon />
          <div className="hero-copy">
            <span className="eyebrow">
              <span /> TEMAN TETAP DEKAT, HITUNGAN TETAP TEPAT
            </span>
            <h1>
              Split bill tanpa drama.
              <br />
              Adil sampai ke pajak.
            </h1>
            <p>
              Dari kopi sore sampai makan rame-rame.
              <br className="mobile-break" /> Bagi tagihan, bukan pertemanan.
            </p>
            <a className="hero-cta" href="#workspace">
              Yuk, mulai patungan <Icon name="arrow" size={16} />
            </a>
            <span className="hero-note">Gratis. Tanpa login. Tanpa ribet.</span>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="doodle-star star-one">✳</div>
            <div className="polaroid coffee-polaroid">
              <span className="paperclip" />
              <div className="coffee-scene">
                <div className="coffee-shadow" />
                <div className="coffee-saucer">
                  <div className="coffee-cup">
                    <div className="latte-art">♡</div>
                  </div>
                </div>
                <span className="coffee-spark">✦</span>
                <span className="coffee-label">a little coffee break</span>
              </div>
              <div className="polaroid-caption">good coffee, better company.</div>
            </div>
            <div className="mini-receipt">
              <span className="receipt-tape" />
              <Icon name="receipt" size={19} />
              <strong>OUR LITTLE BILL</strong>
              <div>
                <span>Coffee & stories</span>
                <span>4 people</span>
              </div>
              <div className="mini-dash" />
              <div>
                <span>Total memories</span>
                <b>priceless</b>
              </div>
              <span className="mini-paid">
                <Icon name="check" size={12} /> split with love
              </span>
            </div>
            <div className="friend-sticker">
              <span className="sticker-avatars">
                <i>A</i>
                <i>B</i>
                <i>C</i>
              </span>
              yang penting bareng.
            </div>
            <span className="handwritten">
              less math, more moments <span>↗</span>
            </span>
            <div className="doodle-star star-two">✧</div>
          </div>
        </section>

        <div className="workspace-heading" id="workspace">
          <div>
            <span className="little-line" />
            <h2>Satu meja, beres bersama.</h2>
          </div>
          <span>
            <Icon name="shield" size={14} /> Data kamu cuma di browser ini
          </span>
        </div>
        <div
          className="mb-5 flex gap-2 overflow-x-auto pb-1 md:hidden"
          aria-label="Langkah patungan"
        >
          {[
            ['acara', '01', 'Acara'],
            ['teman', '02', 'Teman'],
            ['menu', '03', 'Menu'],
            ['pajak', '04', 'Pajak'],
          ].map(([id, number, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#dce6f5] bg-white px-2 text-xs font-semibold text-[#415b82] no-underline"
            >
              <span className="font-mono text-[10px] text-[#5378b2]">{number}</span>
              {label}
            </a>
          ))}
        </div>
        <div className="workspace-grid">
          <div className="form-column">
            <ReceiptScanner onImport={importItems} existingItemCount={bill.items.length} />
            <section className="form-card" id="acara">
              <div className="section-heading">
                <span className="step">01</span>
                <div>
                  <h2>Kasih judul dulu</h2>
                  <p>Biar patungannya punya cerita.</p>
                </div>
                <span className="section-label">THE PLAN</span>
              </div>
              <label className="field-label" htmlFor="event-title">
                Nama acara / patungan
              </label>
              <input
                id="event-title"
                placeholder="Mis. Makan bareng habis kerja"
                value={bill.title}
                onChange={(e) => set('title', e.target.value)}
              />
              <div className="transfer-heading">
                <span>INFO TRANSFER</span>
                <span>Opsional, biar nggak tanya lagi</span>
              </div>
              <div className="transfer-fields">
                <label>
                  Bank / E-wallet
                  <select value={bill.bank} onChange={(e) => set('bank', e.target.value)}>
                    {[
                      'BCA',
                      'Mandiri',
                      'BNI',
                      'BRI',
                      'BSI',
                      'Jago',
                      'SeaBank',
                      'GoPay',
                      'OVO',
                      'DANA',
                      'ShopeePay',
                      'Lainnya',
                    ].map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Nomor rekening / HP
                  <input
                    placeholder="0812..."
                    inputMode="numeric"
                    value={bill.account}
                    onChange={(e) => set('account', e.target.value)}
                  />
                </label>
                <label>
                  Atas nama
                  <input
                    placeholder="Nama pemilik"
                    value={bill.owner}
                    onChange={(e) => set('owner', e.target.value)}
                  />
                </label>
              </div>
            </section>

            <section className="form-card friends-card" id="teman">
              <div className="section-heading">
                <span className="step">02</span>
                <div>
                  <h2>Siapa aja yang ikut?</h2>
                  <p>Masukkan teman satu meja kamu.</p>
                </div>
                <span className="count-badge">{bill.friends.length} teman</span>
              </div>
              <div className="friends-list">
                {bill.friends.map((friend, i) => (
                  <div className={`friend-chip pastel-${i % 4}`} key={friend.id}>
                    <span className="avatar">{friend.name.charAt(0).toUpperCase()}</span>
                    {friend.name}
                    <button
                      aria-label={`Hapus ${friend.name}`}
                      onClick={() => {
                        setBill((prev) => ({
                          ...prev,
                          friends: prev.friends.filter((f) => f.id !== friend.id),
                          items: prev.items.map((item) => ({
                            ...item,
                            people: item.people.filter((id) => id !== friend.id),
                          })),
                        }))
                      }}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                ))}
              </div>
              <form className="add-friend" onSubmit={addFriend}>
                <input
                  aria-label="Nama teman"
                  placeholder="Nama teman kamu..."
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  maxLength={25}
                />
                <button className="blue-button" type="submit">
                  <Icon name="plus" size={16} />
                  Tambah teman
                </button>
              </form>
            </section>

            <section className="form-card menu-card" id="menu">
              <div className="section-heading">
                <span className="step">03</span>
                <div>
                  <h2>Tadi pesan apa aja?</h2>
                  <p>Klik nama teman yang ikut menikmati.</p>
                </div>
                <span className="section-label">THE GOOD STUFF</span>
              </div>
              <div className="items-list">
                {bill.items.map((item, index) => (
                  <div className="menu-item" key={item.id}>
                    <div className="item-fields">
                      <span className="item-number">{String(index + 1).padStart(2, '0')}</span>
                      <label className="item-name">
                        Nama menu
                        <input
                          placeholder="Nama makanan / minuman"
                          value={item.name}
                          onChange={(e) => updateItem(item.id, { name: e.target.value })}
                        />
                      </label>
                      <label className="qty-field">
                        Qty
                        <input
                          type="number"
                          min="1"
                          max="999"
                          value={item.qty}
                          onChange={(e) =>
                            updateItem(item.id, { qty: Math.max(1, Number(e.target.value)) })
                          }
                        />
                      </label>
                      <label className="price-field">
                        Harga satuan
                        <div className="currency-input">
                          <span>Rp</span>
                          <input
                            aria-label={`Harga ${item.name}`}
                            type="number"
                            min="0"
                            value={item.price || ''}
                            placeholder="0"
                            onChange={(e) =>
                              updateItem(item.id, { price: Math.max(0, Number(e.target.value)) })
                            }
                          />
                        </div>
                      </label>
                      <button
                        className="delete-button"
                        aria-label={`Hapus menu ${item.name}`}
                        onClick={() =>
                          set(
                            'items',
                            bill.items.filter((i) => i.id !== item.id),
                          )
                        }
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                    <div className="split-row">
                      <span>Dibagi ke</span>
                      <div className="split-pills">
                        {bill.friends.map((f, i) => (
                          <button
                            key={f.id}
                            aria-pressed={item.people.includes(f.id)}
                            className={`split-pill ${item.people.includes(f.id) ? `selected pastel-${i % 4}` : ''}`}
                            onClick={() =>
                              updateItem(item.id, {
                                people: item.people.includes(f.id)
                                  ? item.people.filter((id) => id !== f.id)
                                  : [...item.people, f.id],
                              })
                            }
                          >
                            {item.people.includes(f.id) && <Icon name="check" size={11} />}
                            {f.name}
                          </button>
                        ))}
                      </div>
                      <button
                        className="select-all"
                        onClick={() =>
                          updateItem(item.id, {
                            people:
                              item.people.length === bill.friends.length
                                ? []
                                : bill.friends.map((f) => f.id),
                          })
                        }
                      >
                        {item.people.length === bill.friends.length && bill.friends.length
                          ? 'Batal semua'
                          : 'Pilih semua'}
                      </button>
                    </div>
                    {!item.people.length && (
                      <p className="item-warning">Pilih teman untuk membagi menu ini.</p>
                    )}
                  </div>
                ))}
              </div>
              {!bill.items.length && (
                <div className="empty-state">
                  <Icon name="coffee" size={27} />
                  <p>Belum ada pesanan. Yuk, tambahkan menu pertama.</p>
                </div>
              )}
              <button
                className="add-item"
                onClick={() =>
                  set('items', [
                    ...bill.items,
                    {
                      id: Date.now(),
                      name: '',
                      qty: 1,
                      price: 0,
                      people: bill.friends.map((f) => f.id),
                    },
                  ])
                }
              >
                <Icon name="plus" size={16} />
                Tambah menu
              </button>
            </section>

            <section className="form-card charges-card" id="pajak">
              <div className="section-heading">
                <span className="step">04</span>
                <div>
                  <h2>Detail kecil, tetap adil.</h2>
                  <p>Pajak, service, dan diskon dibagi proporsional.</p>
                </div>
              </div>
              <div className="charge-fields">
                <label>
                  PB1 / Pajak
                  <div className="unit-input">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={bill.tax || ''}
                      placeholder="0"
                      onChange={(e) =>
                        set('tax', Math.min(100, Math.max(0, Number(e.target.value))))
                      }
                    />
                    <span>%</span>
                  </div>
                </label>
                <label>
                  Service charge
                  <div className="unit-input">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={bill.service || ''}
                      placeholder="0"
                      onChange={(e) =>
                        set('service', Math.min(100, Math.max(0, Number(e.target.value))))
                      }
                    />
                    <span>%</span>
                  </div>
                </label>
                <label>
                  Diskon
                  <div className="currency-input">
                    <span>Rp</span>
                    <input
                      type="number"
                      min="0"
                      value={bill.discount || ''}
                      placeholder="0"
                      onChange={(e) => set('discount', Math.max(0, Number(e.target.value)))}
                    />
                  </div>
                </label>
              </div>
              <div className="info-note">
                <Icon name="spark" size={15} />
                <span>Pesan lebih sedikit, bayar lebih sedikit. Fair, kan?</span>
              </div>
            </section>
          </div>

          <aside className="receipt-column" id="struk">
            <div className="receipt-frame">
              <Ribbon />
              <div className="frame-heading">
                <span>THE MOMENT OF TRUTH</span>
                <Icon name="spark" size={17} />
              </div>
              <span className="paperclip receipt-clip" />
              <div className="receipt-paper">
                <div className="receipt-logo">
                  PatungIn<span>.</span>
                </div>
                <span className="receipt-tagline">SEDIKIT HITUNG, BANYAK CERITA</span>
                <div className="receipt-event">
                  <h3>{bill.title || 'Patungan kita'}</h3>
                  <span>
                    {bill.friends.length} teman · {bill.items.length} menu · banyak cerita
                  </span>
                </div>
                <div className="receipt-rule" />
                <div className="receipt-line">
                  <span>Subtotal menu</span>
                  <b>{money(totals.subtotal)}</b>
                </div>
                <div className="receipt-line muted">
                  <span>PB1 / Pajak ({bill.tax}%)</span>
                  <span>{money(totals.tax)}</span>
                </div>
                <div className="receipt-line muted">
                  <span>Service ({bill.service}%)</span>
                  <span>{money(totals.service)}</span>
                </div>
                <div className="receipt-line muted">
                  <span>Diskon</span>
                  <span className={totals.discount ? 'green-text' : ''}>
                    −{money(totals.discount)}
                  </span>
                </div>
                <div className="receipt-total">
                  <span>Total bareng-bareng</span>
                  <strong>{money(totals.total)}</strong>
                </div>
                <div className="receipt-rule" />
                <div className="individual-heading">
                  <span>BAGIAN MASING-MASING</span>
                  <span>Sudah termasuk pajak & service</span>
                </div>
                <div className="person-list">
                  {totals.people.map((p, i) => (
                    <div className="person-block" key={p.id}>
                      <button
                        className="person-total"
                        onClick={() => setExpanded(expanded === p.id ? null : p.id)}
                        aria-expanded={expanded === p.id}
                      >
                        <span className={`person-avatar pastel-${i % 4}`}>
                          {p.name.charAt(0).toUpperCase()}
                        </span>
                        <span>
                          {p.name}
                          <small>
                            {bill.items.filter((item) => item.people.includes(p.id)).length} menu
                          </small>
                        </span>
                        <strong>{money(p.total)}</strong>
                        <span className={`person-expand ${expanded === p.id ? 'is-open' : ''}`}>
                          ⌄
                        </span>
                      </button>
                      {expanded === p.id && (
                        <div className="person-breakdown">
                          <div>
                            <span>Bagian menu</span>
                            <span>{money(p.base)}</span>
                          </div>
                          <div>
                            <span>Pajak + service</span>
                            <span>{money(p.tax + p.service)}</span>
                          </div>
                          {p.discount > 0 && (
                            <div>
                              <span>Diskon</span>
                              <span>−{money(p.discount)}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {!bill.friends.length && (
                  <p className="receipt-empty">Tambahkan teman untuk mulai membagi.</p>
                )}
                {unassigned && (
                  <p className="receipt-warning">
                    Ada menu yang belum dibagi. Pilih teman agar totalnya pas.
                  </p>
                )}
                {bill.account && (
                  <div className="payment-box">
                    <span>BOLEH TRANSFER KE SINI</span>
                    <div>
                      <b>{bill.bank}</b>
                      <strong>{bill.account}</strong>
                      <button
                        aria-label="Salin nomor rekening"
                        onClick={() => copy(bill.account, 'Nomor rekening berhasil disalin.')}
                      >
                        <Icon name="link" size={13} />
                      </button>
                    </div>
                    <p>a.n. {bill.owner || '—'}</p>
                  </div>
                )}
                <div className="receipt-thanks">
                  <span>makasih, teman baik!</span>
                  <p>Next time, kita cerita lagi.</p>
                  <div className="barcode" />
                </div>
              </div>
              <div className="receipt-actions">
                <button className="download-button" onClick={download}>
                  <Icon name="down" size={17} />
                  Download Struk <span>(PNG)</span>
                </button>
                <button
                  className="whatsapp-button"
                  onClick={() => copy(receiptLines().join('\n'), 'Teks siap ditempel ke WhatsApp!')}
                >
                  <Icon name="chat" size={17} />
                  Salin Teks WhatsApp
                </button>
              </div>
              <div className="frame-footnote">
                <Icon name="check" size={12} /> Hitungan otomatis. Pertemanan tetap manis.
              </div>
            </div>
            <div className="under-receipt">
              <span>Good friends. Good food. Fair split.</span>
              <Icon name="spark" size={15} />
            </div>
          </aside>
        </div>
        <footer>
          <a href="#" className="footer-logo">
            PatungIn.
          </a>
          <span>Dibuat untuk momen bareng, bukan ribet bareng.</span>
          <span>Made with care, for your circle.</span>
        </footer>
      </main>
      <div className="mobile-summary">
        <div>
          <span>Total patungan{unassigned ? ' · belum semua dibagi' : ''}</span>
          <strong>{money(totals.total)}</strong>
        </div>
        <a href="#struk">
          Lihat struk <Icon name="arrow" size={18} />
        </a>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={18} />
          {toast}
        </div>
      )}
      {resetOpen && (
        <div className="modal-backdrop" onClick={() => setResetOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-title"
            className="reset-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="modal-icon">
              <Icon name="reset" size={24} />
            </span>
            <h2 id="reset-title">Mulai cerita baru?</h2>
            <p>
              Semua menu, teman, dan info transfer akan dikosongkan. Pastikan strukmu sudah
              disimpan, ya.
            </p>
            <div>
              <button onClick={() => setResetOpen(false)}>Batal</button>
              <button
                className="blue-button"
                onClick={() => {
                  setBill(structuredClone(empty))
                  setResetOpen(false)
                  history.replaceState(null, '', location.pathname + location.search)
                  notify('Siap untuk patungan baru.')
                }}
              >
                Ya, reset semua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
export default App
