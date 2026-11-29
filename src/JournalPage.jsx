import { useMemo, useState } from 'react'

function detectSession(isoDate) {
  if (!isoDate) return 'London'
  const h = new Date(isoDate).getUTCHours()
  if (h >= 0 && h < 7) return 'Asia'
  if (h >= 7 && h < 9) return 'Frankfurt'
  if (h >= 9 && h < 14) return 'London'
  return 'New York'
}

function formatMoney(val) {
  const n = Number(val || 0)
  const sign = n > 0 ? '+' : n < 0 ? '-' : ''
  return `${sign}${Math.abs(n).toFixed(2)} $`
}

export default function JournalPage({ accounts, allTrades, lang }) {
  const [viewMode, setViewMode] = useState('gallery') // 'list' | 'calendar' | 'gallery'
  const [searchQuery, setSearchQuery] = useState('')
  const [symbolFilter, setSymbolFilter] = useState('ALL')
  const [accountFilter, setAccountFilter] = useState('ALL')
  const [sessionFilter, setSessionFilter] = useState('ALL')
  const [resultFilter, setResultFilter] = useState('ALL') // 'ALL' | 'WIN' | 'LOSS'
  const [sideFilter, setSideFilter] = useState('ALL') // 'ALL' | 'LONG' | 'SHORT'

  // Месяц для режима "Календарь"
  const [calDate, setCalDate] = useState(() => new Date())

  const accountNameById = useMemo(() => {
    const map = {}
    for (const a of accounts) map[a.id] = a.name
    return map
  }, [accounts])

  const uniqueSymbols = useMemo(() => {
    const set = new Set(allTrades.map((t) => (t.symbol || 'EURUSD').toUpperCase()))
    return Array.from(set)
  }, [allTrades])

  const filteredTrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return allTrades.filter((tr) => {
      const sym = (tr.symbol || 'EURUSD').toUpperCase()
      const dir = (tr.direction || 'LONG').toUpperCase()
      const sess = detectSession(tr.created_at)
      const p = Number(tr.pnl || 0)
      const accName = (accountNameById[tr.account_id] || '').toLowerCase()

      if (symbolFilter !== 'ALL' && sym !== symbolFilter) return false
      if (accountFilter !== 'ALL' && tr.account_id !== accountFilter) return false
      if (sessionFilter !== 'ALL' && sess !== sessionFilter) return false
      if (sideFilter !== 'ALL' && dir !== sideFilter) return false
      if (resultFilter === 'WIN' && p <= 0) return false
      if (resultFilter === 'LOSS' && p >= 0) return false
      if (q) {
        const hay = `${sym} ${accName} ${tr.note || ''} ${sess}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [allTrades, searchQuery, symbolFilter, accountFilter, sessionFilter, resultFilter, sideFilter, accountNameById])

  // Сетка месяца + колонка "Неделя 1..5" для режима Календарь
  const calendarWeeks = useMemo(() => {
    const year = calDate.getFullYear()
    const month = calDate.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)

    // Сдвиг к понедельнику (0 = Пн ... 6 = Вс)
    const startOffset = (firstDay.getDay() + 6) % 7
    const totalDays = lastDay.getDate()

    const tradesByDate = {}
    for (const tr of filteredTrades) {
      if (!tr.created_at) continue
      const key = new Date(tr.created_at).toISOString().slice(0, 10)
      if (!tradesByDate[key]) tradesByDate[key] = { pnl: 0, count: 0 }
      tradesByDate[key].pnl += Number(tr.pnl || 0)
      tradesByDate[key].count += 1
    }

    const weeks = []
    let currentWeek = []

    for (let i = 0; i < startOffset; i++) {
      currentWeek.push(null)
    }

    for (let day = 1; day <= totalDays; day++) {
      const dObj = new Date(Date.UTC(year, month, day))
      const key = dObj.toISOString().slice(0, 10)
      currentWeek.push({
        day,
        key,
        data: tradesByDate[key] || null,
      })

      if (currentWeek.length === 7) {
        weeks.push(currentWeek)
        currentWeek = []
      }
    }

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) currentWeek.push(null)
      weeks.push(currentWeek)
    }

    return weeks.map((days, idx) => {
      let weekPnl = 0
      let weekTrades = 0
      for (const cell of days) {
        if (cell?.data) {
          weekPnl += cell.data.pnl
          weekTrades += cell.data.count
        }
      }
      return { weekNum: idx + 1, days, weekPnl, weekTrades }
    })
  }, [calDate, filteredTrades])

  const monthLabel = calDate.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 pb-28 space-y-4">
      {/* Панель фильтров как на референсе */}
      <div className="rounded-2xl liquid-panel p-3.5 flex flex-wrap items-center gap-2 font-mono text-xs">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={lang === 'ru' ? 'Поиск по символу, счёту, заметке...' : 'Search symbol, account, note...'}
          className="flex-1 min-w-[200px] rounded-xl border border-white/15 bg-[#050914]/80 px-3 py-2 text-white outline-none focus:border-sky-400/50"
        />

        <select
          value={symbolFilter}
          onChange={(e) => setSymbolFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#050914]/80 px-2.5 py-2 text-slate-200 outline-none"
        >
          <option value="ALL">{lang === 'ru' ? 'Все символы' : 'All Symbols'}</option>
          {uniqueSymbols.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#050914]/80 px-2.5 py-2 text-slate-200 outline-none"
        >
          <option value="ALL">{lang === 'ru' ? 'Все счета' : 'All Accounts'}</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          value={sessionFilter}
          onChange={(e) => setSessionFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#050914]/80 px-2.5 py-2 text-slate-200 outline-none"
        >
          <option value="ALL">{lang === 'ru' ? 'Все сессии' : 'All Sessions'}</option>
          <option value="Asia">Asia</option>
          <option value="Frankfurt">Frankfurt</option>
          <option value="London">London</option>
          <option value="New York">New York</option>
        </select>

        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#050914]/80 px-2.5 py-2 text-slate-200 outline-none"
        >
          <option value="ALL">{lang === 'ru' ? 'Любой результат' : 'Any Result'}</option>
          <option value="WIN">{lang === 'ru' ? 'Прибыль (+)' : 'Profit (+)'}</option>
          <option value="LOSS">{lang === 'ru' ? 'Убыток (-)' : 'Loss (-)'}</option>
        </select>

        <select
          value={sideFilter}
          onChange={(e) => setSideFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#050914]/80 px-2.5 py-2 text-slate-200 outline-none"
        >
          <option value="ALL">{lang === 'ru' ? 'Любая сторона' : 'Any Side'}</option>
          <option value="LONG">LONG</option>
          <option value="SHORT">SHORT</option>
        </select>

        <span className="ml-auto text-[11px] text-slate-400">
          {lang === 'ru'
            ? `Показано ${filteredTrades.length} из ${allTrades.length}`
            : `Showing ${filteredTrades.length} of ${allTrades.length}`}
        </span>
      </div>

      {/* Верхняя полоса режимов: Список / Календарь / Галерея */}
      <div className="rounded-2xl liquid-panel p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="font-semibold text-sm text-white">
            {lang === 'ru' ? 'Журнал и аналитика сделок' : 'Trade Journal & Analytics'}
          </div>

          <div className="inline-flex rounded-xl border border-white/15 bg-[#050914]/80 p-1 font-mono text-xs">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'list' ? 'liquid-btn text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'ru' ? '☰ Список' : '☰ List'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'calendar' ? 'liquid-btn text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'ru' ? '📅 Календарь' : '📅 Calendar'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('gallery')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'gallery' ? 'liquid-btn text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'ru' ? '⊞ Галерея' : '⊞ Gallery'}
            </button>
          </div>
        </div>

        {/* РЕЖИМ 1: ГАЛЕРЕЯ */}
        {viewMode === 'gallery' && (
          <>
            {filteredTrades.length === 0 ? (
              <div className="py-12 text-center font-mono text-xs text-slate-400">
                {lang === 'ru' ? 'Нет сделок по выбранным фильтрам' : 'No trades match selected filters'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {filteredTrades.map((tr) => {
                  const p = Number(tr.pnl || 0)
                  const isWin = p >= 0
                  const sess = detectSession(tr.created_at)
                  const dt = tr.created_at
                    ? new Date(tr.created_at).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''

                  return (
                    <div key={tr.id} className="space-y-1.5">
                      <div
                        className={`rounded-2xl border p-4 h-44 flex flex-col justify-between relative overflow-hidden transition hover:scale-[1.01] ${
                          isWin
                            ? 'border-emerald-400/30 bg-gradient-to-br from-[#071525] via-[#071c24] to-[#050a14]'
                            : 'border-rose-400/30 bg-gradient-to-br from-[#071224] via-[#1a0b18] to-[#050a14]'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-bold text-white">{(tr.symbol || 'EURUSD').toUpperCase()}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] ${
                              (tr.direction || 'LONG') === 'LONG'
                                ? 'bg-sky-500/15 text-sky-200 border border-sky-400/30'
                                : 'bg-indigo-500/15 text-indigo-200 border border-indigo-400/30'
                            }`}
                          >
                            {(tr.direction || 'LONG').toUpperCase()}
                          </span>
                        </div>

                        <div className="text-center my-auto">
                          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-400 mb-0.5">
                            {isWin ? (lang === 'ru' ? 'ПРИБЫЛЬ' : 'PROFIT') : lang === 'ru' ? 'УБЫТОК' : 'LOSS'}
                          </div>
                          <div
                            className={`font-mono text-2xl font-bold tabular-nums ${
                              isWin ? 'text-emerald-300' : 'text-rose-400'
                            }`}
                          >
                            {formatMoney(p)}
                          </div>
                        </div>

                        <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 border-t border-white/10 pt-2">
                          <span className="truncate max-w-[110px]">{accountNameById[tr.account_id] || 'Prop'}</span>
                          <span className="text-sky-200/80">{sess}</span>
                        </div>
                      </div>

                      <div className="px-1 flex items-center justify-between font-mono text-[11px] text-slate-400">
                        <span>{dt}</span>
                        {tr.note && <span className="truncate max-w-[140px] text-slate-500">{tr.note}</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* РЕЖИМ 2: СПИСОК */}
        {viewMode === 'list' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 text-[11px]">
                  <th className="py-2.5 px-3">{lang === 'ru' ? 'Дата' : 'Date'}</th>
                  <th className="py-2.5 px-3">{lang === 'ru' ? 'Счёт' : 'Account'}</th>
                  <th className="py-2.5 px-3">{lang === 'ru' ? 'Инструмент' : 'Symbol'}</th>
                  <th className="py-2.5 px-3">{lang === 'ru' ? 'Сторона' : 'Side'}</th>
                  <th className="py-2.5 px-3">{lang === 'ru' ? 'Сессия' : 'Session'}</th>
                  <th className="py-2.5 px-3">{lang === 'ru' ? 'Заметка' : 'Note'}</th>
                  <th className="py-2.5 px-3 text-right">PnL ($)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredTrades.map((tr) => {
                  const p = Number(tr.pnl || 0)
                  return (
                    <tr key={tr.id} className="hover:bg-white/[0.03]">
                      <td className="py-2.5 px-3 text-slate-400">
                        {tr.created_at ? new Date(tr.created_at).toLocaleString() : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-200">{accountNameById[tr.account_id] || 'Prop'}</td>
                      <td className="py-2.5 px-3 font-bold text-white">{(tr.symbol || 'EURUSD').toUpperCase()}</td>
                      <td className="py-2.5 px-3 text-sky-200">{(tr.direction || 'LONG').toUpperCase()}</td>
                      <td className="py-2.5 px-3 text-slate-300">{detectSession(tr.created_at)}</td>
                      <td className="py-2.5 px-3 text-slate-400 max-w-xs truncate">{tr.note || '—'}</td>
                      <td className={`py-2.5 px-3 text-right font-bold ${p >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                        {formatMoney(p)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* РЕЖИМ 3: КАЛЕНДАРЬ С НЕДЕЛЯМИ */}
        {viewMode === 'calendar' && (
          <div className="space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth() - 1, 1))}
                  className="px-2.5 py-1 rounded-lg border border-white/15 bg-white/5 hover:text-white cursor-pointer"
                >
                  ‹
                </button>
                <span className="font-semibold text-sm text-white capitalize px-2">{monthLabel}</span>
                <button
                  type="button"
                  onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1))}
                  className="px-2.5 py-1 rounded-lg border border-white/15 bg-white/5 hover:text-white cursor-pointer"
                >
                  ›
                </button>
              </div>
            </div>

            <div className="grid grid-cols-8 gap-2 text-[11px] text-slate-400 text-center">
              {(lang === 'ru'
                ? ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС', 'НЕДЕЛЯ']
                : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'WEEK']
              ).map((h) => (
                <div key={h} className="py-1">
                  {h}
                </div>
              ))}
            </div>

            <div className="space-y-2">
              {calendarWeeks.map((w) => (
                <div key={w.weekNum} className="grid grid-cols-8 gap-2">
                  {w.days.map((cell, idx) => {
                    if (!cell) {
                      return <div key={idx} className="h-20 rounded-xl border border-white/[0.04] bg-[#040814]/40" />
                    }
                    const pnl = cell.data?.pnl || 0
                    const hasTrades = Boolean(cell.data)
                    return (
                      <div
                        key={cell.key}
                        className={`h-20 rounded-xl border p-2 flex flex-col justify-between ${
                          !hasTrades
                            ? 'border-white/10 bg-[#050914]/70'
                            : pnl >= 0
                            ? 'border-emerald-400/35 bg-emerald-500/15'
                            : 'border-rose-400/35 bg-rose-500/15'
                        }`}
                      >
                        <span className="text-[11px] text-slate-400">{cell.day}</span>
                        {hasTrades && (
                          <div>
                            <div className={`font-bold text-xs ${pnl >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                              {pnl >= 0 ? `+$${pnl.toFixed(0)}` : `-$${Math.abs(pnl).toFixed(0)}`}
                            </div>
                            <div className="text-[10px] text-slate-300/80">
                              {cell.data.count} {lang === 'ru' ? 'сд.' : 'tr.'}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {/* 8-я колонка: итог недели */}
                  <div className="h-20 rounded-xl border border-indigo-400/25 bg-indigo-500/[0.08] p-2 flex flex-col justify-between">
                    <span className="text-[10px] text-indigo-200/80">
                      {lang === 'ru' ? `НЕДЕЛЯ ${w.weekNum}` : `WEEK ${w.weekNum}`}
                    </span>
                    {w.weekTrades > 0 ? (
                      <div>
                        <div className={`font-bold text-xs ${w.weekPnl >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                          {w.weekPnl >= 0 ? `+$${w.weekPnl.toFixed(0)}` : `-$${Math.abs(w.weekPnl).toFixed(0)}`}
                        </div>
                        <div className="text-[10px] text-slate-300/80">
                          {w.weekTrades} {lang === 'ru' ? 'сд.' : 'tr.'}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-500">—</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}