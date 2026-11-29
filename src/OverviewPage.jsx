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
  return `${sign}$${Math.abs(n).toFixed(2)}`
}

export default function OverviewPage({ accounts, allTrades, lang, onGoAccounts }) {
  const [selectedAccFilter, setSelectedAccFilter] = useState('all')
  const [periodFilter, setPeriodFilter] = useState('all') // '7d' | '30d' | '90d' | 'all'
  const [sideFilter, setSideFilter] = useState('ALL') // 'ALL' | 'LONG' | 'SHORT'

  const filteredTrades = useMemo(() => {
    const now = Date.now()
    const daysMap = { '7d': 7, '30d': 30, '90d': 90 }
    const cutoff = daysMap[periodFilter] ? now - daysMap[periodFilter] * 86400000 : 0

    return [...allTrades]
      .filter((tr) => {
        if (selectedAccFilter !== 'all' && tr.account_id !== selectedAccFilter) return false
        if (sideFilter !== 'ALL' && (tr.direction || 'LONG').toUpperCase() !== sideFilter) return false
        if (cutoff && tr.created_at && new Date(tr.created_at).getTime() < cutoff) return false
        return true
      })
      .sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0))
  }, [allTrades, selectedAccFilter, periodFilter, sideFilter])

  const stats = useMemo(() => {
    let netPnl = 0
    let grossProfit = 0
    let grossLoss = 0
    let wins = 0
    let losses = 0
    let maxWin = 0
    let maxLoss = 0
    let curStreak = 0
    let maxWinStreak = 0
    let maxLossStreak = 0
    let tmpWin = 0
    let tmpLoss = 0

    let longPnl = 0
    let longCount = 0
    let shortPnl = 0
    let shortCount = 0

    const equityPoints = [0]
    let running = 0

    const weekdayMap = [0, 0, 0, 0, 0] // Пн - Пт
    const sessionMap = {
      Asia: { pnl: 0, count: 0 },
      Frankfurt: { pnl: 0, count: 0 },
      London: { pnl: 0, count: 0 },
      'New York': { pnl: 0, count: 0 },
    }
    const symbolMap = {}
    const dayMap = {}

    for (const tr of filteredTrades) {
      const p = Number(tr.pnl || 0)
      netPnl += p
      running += p
      equityPoints.push(running)

      if (p > 0) {
        wins++
        grossProfit += p
        if (p > maxWin) maxWin = p
        tmpWin++
        tmpLoss = 0
        if (tmpWin > maxWinStreak) maxWinStreak = tmpWin
        curStreak = curStreak >= 0 ? curStreak + 1 : 1
      } else if (p < 0) {
        losses++
        grossLoss += Math.abs(p)
        if (p < maxLoss) maxLoss = p
        tmpLoss++
        tmpWin = 0
        if (tmpLoss > maxLossStreak) maxLossStreak = tmpLoss
        curStreak = curStreak <= 0 ? curStreak - 1 : -1
      }

      const dir = (tr.direction || 'LONG').toUpperCase()
      if (dir === 'SHORT') {
        shortPnl += p
        shortCount++
      } else {
        longPnl += p
        longCount++
      }

      const d = tr.created_at ? new Date(tr.created_at) : new Date()
      const wd = d.getDay() // 0 Sun .. 6 Sat
      if (wd >= 1 && wd <= 5) weekdayMap[wd - 1] += p

      const sess = detectSession(tr.created_at)
      sessionMap[sess].pnl += p
      sessionMap[sess].count += 1

      const sym = (tr.symbol || 'EURUSD').toUpperCase()
      if (!symbolMap[sym]) symbolMap[sym] = { symbol: sym, pnl: 0, count: 0, wins: 0 }
      symbolMap[sym].pnl += p
      symbolMap[sym].count += 1
      if (p > 0) symbolMap[sym].wins += 1

      const dayKey = d.toISOString().slice(0, 10)
      if (!dayMap[dayKey]) dayMap[dayKey] = { pnl: 0, count: 0 }
      dayMap[dayKey].pnl += p
      dayMap[dayKey].count += 1
    }

    const total = filteredTrades.length
    const winrate = total > 0 ? (wins / total) * 100 : 0
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0
    const avgWin = wins > 0 ? grossProfit / wins : 0
    const avgLoss = losses > 0 ? -(grossLoss / losses) : 0
    const expectancy = total > 0 ? netPnl / total : 0

    // Скоринг трейдера 0..100
    const wrScore = Math.min(100, winrate * 1.4)
    const pfScore = Math.min(100, profitFactor * 35)
    const consistencyScore = total > 0 ? Math.max(20, 100 - maxLossStreak * 12) : 0
    const propScore = total > 0 ? Math.round((wrScore + pfScore + consistencyScore) / 3) : 0

    const topSymbols = Object.values(symbolMap).sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl)).slice(0, 4)

    return {
      total,
      netPnl,
      winrate,
      wins,
      losses,
      profitFactor,
      avgWin,
      avgLoss,
      maxWin,
      maxLoss,
      expectancy,
      curStreak,
      maxWinStreak,
      maxLossStreak,
      longPnl,
      longCount,
      shortPnl,
      shortCount,
      equityPoints,
      weekdayMap,
      sessionMap,
      topSymbols,
      dayMap,
      propScore,
    }
  }, [filteredTrades])

  // SVG координатная сетка для Equity Curve
  const svgWidth = 640
  const svgHeight = 190
  const minEq = Math.min(...stats.equityPoints, 0)
  const maxEq = Math.max(...stats.equityPoints, 10)
  const rangeEq = Math.max(1, maxEq - minEq)
  const polylinePoints = stats.equityPoints
    .map((val, idx) => {
      const x =
        stats.equityPoints.length === 1
          ? svgWidth / 2
          : (idx / (stats.equityPoints.length - 1)) * (svgWidth - 20) + 10
      const y = svgHeight - 16 - ((val - minEq) / rangeEq) * (svgHeight - 32)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  const maxAbsWeekday = Math.max(...stats.weekdayMap.map((v) => Math.abs(v)), 1)
  const weekdayLabels = lang === 'ru' ? ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ'] : ['MON', 'TUE', 'WED', 'THU', 'FRI']

  // Последние 28 дней для мини-календаря
  const miniDays = useMemo(() => {
    const arr = []
    const today = new Date()
    for (let i = 27; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000)
      const key = d.toISOString().slice(0, 10)
      arr.push({
        key,
        dayNum: d.getDate(),
        info: stats.dayMap[key] || null,
      })
    }
    return arr
  }, [stats.dayMap])

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 pb-28 space-y-5">
      {/* Шапка "Пульс эффективности" */}
      <div className="rounded-3xl liquid-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div className="space-y-1 z-10">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] px-2.5 py-0.5 rounded-full border border-sky-400/30 bg-sky-500/10 text-sky-200">
            <span>PROPGUARD ANALYTICS ENGINE</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {lang === 'ru' ? 'Пульс эффективности' : 'Performance Pulse'}
          </h1>
          <p className="text-xs text-slate-300/80 font-mono">
            {lang === 'ru'
              ? `Всего сделок: ${stats.total} • Активных счетов: ${accounts.length}`
              : `Total trades: ${stats.total} • Connected accounts: ${accounts.length}`}
          </p>
        </div>

        {/* Фильтры периода и счёта */}
        <div className="flex flex-wrap items-center gap-2 z-10 font-mono text-xs">
          <select
            value={selectedAccFilter}
            onChange={(e) => setSelectedAccFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#050914]/85 px-3 py-2 text-slate-200 outline-none"
          >
            <option value="all">{lang === 'ru' ? 'Все счета' : 'All Accounts'}</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#050914]/85 px-3 py-2 text-slate-200 outline-none"
          >
            <option value="all">{lang === 'ru' ? 'Всё время' : 'All Time'}</option>
            <option value="7d">{lang === 'ru' ? '7 дней' : '7 Days'}</option>
            <option value="30d">{lang === 'ru' ? '30 дней' : '30 Days'}</option>
            <option value="90d">{lang === 'ru' ? '90 дней' : '90 Days'}</option>
          </select>

          <select
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#050914]/85 px-3 py-2 text-slate-200 outline-none"
          >
            <option value="ALL">{lang === 'ru' ? 'Любая сторона' : 'All Sides'}</option>
            <option value="LONG">LONG</option>
            <option value="SHORT">SHORT</option>
          </select>
        </div>
      </div>

      {/* 4 главные карточки KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl liquid-panel p-4 space-y-2">
          <div className="font-mono text-[11px] uppercase text-slate-400">
            {lang === 'ru' ? 'Чистый PnL за период' : 'Net Period PnL'}
          </div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              stats.netPnl < 0 ? 'text-rose-400' : 'text-emerald-300'
            }`}
          >
            {formatMoney(stats.netPnl)}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            {lang === 'ru' ? `Ожидание: ${formatMoney(stats.expectancy)} / сделка` : `Expectancy: ${formatMoney(stats.expectancy)}`}
          </div>
        </div>

        <div className="rounded-2xl liquid-panel p-4 space-y-2">
          <div className="flex items-center justify-between font-mono text-[11px] uppercase text-slate-400">
            <span>{lang === 'ru' ? 'Винрейт (Winrate)' : 'Winrate'}</span>
            <span className="text-sky-300">
              {stats.wins}W / {stats.losses}L
            </span>
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {stats.winrate.toFixed(1)}%
          </div>
          <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
              style={{ width: `${Math.min(100, stats.winrate)}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl liquid-panel p-4 space-y-2">
          <div className="font-mono text-[11px] uppercase text-slate-400">
            {lang === 'ru' ? 'Профит-фактор' : 'Profit Factor'}
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {stats.profitFactor.toFixed(2)}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            {lang === 'ru'
              ? `Ср. плюс ${formatMoney(stats.avgWin)} / минус ${formatMoney(stats.avgLoss)}`
              : `Avg W ${formatMoney(stats.avgWin)} / L ${formatMoney(stats.avgLoss)}`}
          </div>
        </div>

        <div className="rounded-2xl liquid-panel p-4 space-y-2">
          <div className="font-mono text-[11px] uppercase text-slate-400">
            {lang === 'ru' ? 'Текущая серия' : 'Current Streak'}
          </div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              stats.curStreak > 0
                ? 'text-emerald-300'
                : stats.curStreak < 0
                ? 'text-rose-400'
                : 'text-slate-200'
            }`}
          >
            {stats.curStreak > 0 ? `+${stats.curStreak} WIN` : stats.curStreak < 0 ? `${stats.curStreak} LOSS` : '0'}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            {lang === 'ru'
              ? `Макс. серия: +${stats.maxWinStreak} / -${stats.maxLossStreak}`
              : `Max streak: +${stats.maxWinStreak} / -${stats.maxLossStreak}`}
          </div>
        </div>
      </div>

      {/* Кривая капитала + PropGuard Score */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl liquid-panel p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-sm text-white">
                {lang === 'ru' ? 'Кривая капитала (Equity Curve)' : 'Equity Curve'}
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                {lang === 'ru' ? 'Кумулятивный результат по закрытым сделкам' : 'Cumulative PnL across closed trades'}
              </span>
            </div>
            <span
              className={`font-mono text-sm font-bold ${
                stats.netPnl >= 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {formatMoney(stats.netPnl)}
            </span>
          </div>

          <div className="w-full overflow-hidden rounded-xl border border-white/10 bg-[#040814]/80 p-2">
            <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-44">
              <defs>
                <linearGradient id="pgEqGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor={stats.netPnl >= 0 ? '#34d399' : '#fb7185'} />
                </linearGradient>
              </defs>
              <line x1="0" y1={svgHeight / 2} x2={svgWidth} y2={svgHeight / 2} stroke="rgba(255,255,255,0.07)" strokeDasharray="4 4" />
              <polyline
                fill="none"
                stroke="url(#pgEqGrad)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylinePoints}
              />
            </svg>
          </div>
        </div>

        {/* Скоринг трейдера */}
        <div className="lg:col-span-4 rounded-2xl liquid-panel p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-white">
              {lang === 'ru' ? 'Индекс дисциплины' : 'Discipline Score'}
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 text-indigo-200">
              PropGuard AI
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-mono text-4xl font-bold text-white">{stats.propScore}</span>
            <span className="font-mono text-xs text-slate-400">/ 100</span>
          </div>

          <div className="space-y-2.5 font-mono text-xs">
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>{lang === 'ru' ? 'Винрейт' : 'Winrate'}</span>
                <span>{stats.winrate.toFixed(0)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900">
                <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.min(100, stats.winrate)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>{lang === 'ru' ? 'Профит-фактор' : 'Profit Factor'}</span>
                <span>{stats.profitFactor.toFixed(2)}</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900">
                <div className="h-full rounded-full bg-emerald-400" style={{ width: `${Math.min(100, stats.profitFactor * 33)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>{lang === 'ru' ? 'Контроль серий' : 'Streak Control'}</span>
                <span>{Math.max(0, 100 - stats.maxLossStreak * 15)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900">
                <div
                  className="h-full rounded-full bg-indigo-400"
                  style={{ width: `${Math.max(10, 100 - stats.maxLossStreak * 15)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3 колонки: Прибыль/Убыток, Лонг vs Шорт, Дни недели */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Прибыль / Убыток */}
        <div className="rounded-2xl liquid-panel p-4 space-y-3 font-mono text-xs">
          <div className="font-sans font-semibold text-sm text-white">
            {lang === 'ru' ? 'Прибыль и убыток' : 'Profit & Loss Breakdown'}
          </div>
          <div className="space-y-2 pt-1">
            <div className="flex justify-between">
              <span className="text-slate-400">{lang === 'ru' ? 'Средняя прибыль' : 'Avg Win'}</span>
              <span className="text-emerald-300">{formatMoney(stats.avgWin)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{lang === 'ru' ? 'Средний убыток' : 'Avg Loss'}</span>
              <span className="text-rose-400">{formatMoney(stats.avgLoss)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{lang === 'ru' ? 'Макс. прибыль' : 'Best Trade'}</span>
              <span className="text-emerald-300">{formatMoney(stats.maxWin)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{lang === 'ru' ? 'Макс. убыток' : 'Worst Trade'}</span>
              <span className="text-rose-400">{formatMoney(stats.maxLoss)}</span>
            </div>
          </div>
        </div>

        {/* Лонг vs Шорт */}
        <div className="rounded-2xl liquid-panel p-4 space-y-3 font-mono text-xs">
          <div className="font-sans font-semibold text-sm text-white">
            {lang === 'ru' ? 'Лонг против Шорта' : 'Long vs Short'}
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3">
              <div className="text-[11px] text-emerald-200">LONG ({stats.longCount})</div>
              <div className={`text-base font-bold mt-1 ${stats.longPnl >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                {formatMoney(stats.longPnl)}
              </div>
            </div>
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
              <div className="text-[11px] text-sky-200">SHORT ({stats.shortCount})</div>
              <div className={`text-base font-bold mt-1 ${stats.shortPnl >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                {formatMoney(stats.shortPnl)}
              </div>
            </div>
          </div>
        </div>

        {/* PnL по дням недели */}
        <div className="rounded-2xl liquid-panel p-4 space-y-3 font-mono text-xs">
          <div className="font-sans font-semibold text-sm text-white">
            {lang === 'ru' ? 'PnL по дням недели' : 'PnL by Weekday'}
          </div>
          <div className="grid grid-cols-5 gap-2 items-end h-28 pt-2">
            {stats.weekdayMap.map((val, idx) => {
              const heightPct = Math.max(12, Math.round((Math.abs(val) / maxAbsWeekday) * 100))
              return (
                <div key={idx} className="flex flex-col items-center justify-end h-full gap-1">
                  <span className={`text-[10px] ${val >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                    {val === 0 ? '$0' : val > 0 ? `+$${val.toFixed(0)}` : `-$${Math.abs(val).toFixed(0)}`}
                  </span>
                  <div
                    className={`w-full rounded-t-lg transition-all ${
                      val > 0 ? 'bg-emerald-400/75' : val < 0 ? 'bg-rose-400/75' : 'bg-white/10'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[10px] text-slate-400">{weekdayLabels[idx]}</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Мини-календарь + Торговые сессии + Топ инструменты */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Мини-календарь (28 дней) */}
        <div className="rounded-2xl liquid-panel p-4 space-y-3 font-mono text-xs">
          <div className="font-sans font-semibold text-sm text-white">
            {lang === 'ru' ? 'Календарь (последние 28 дней)' : '28-Day PnL Heatmap'}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {miniDays.map((d) => {
              const pnl = d.info?.pnl || 0
              return (
                <div
                  key={d.key}
                  title={`${d.key}: ${formatMoney(pnl)}`}
                  className={`aspect-square rounded-lg border flex flex-col items-center justify-center text-[10px] ${
                    !d.info
                      ? 'border-white/10 bg-[#050914]/60 text-slate-500'
                      : pnl >= 0
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200 font-bold'
                      : 'border-rose-400/40 bg-rose-500/20 text-rose-200 font-bold'
                  }`}
                >
                  <span>{d.dayNum}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Торговые сессии */}
        <div className="rounded-2xl liquid-panel p-4 space-y-3 font-mono text-xs">
          <div className="font-sans font-semibold text-sm text-white">
            {lang === 'ru' ? 'Торговые сессии' : 'Trading Sessions'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(stats.sessionMap).map(([sessName, data]) => (
              <div key={sessName} className="rounded-xl border border-white/10 bg-[#050914]/70 p-2.5">
                <div className="text-[11px] text-slate-400">{sessName}</div>
                <div className={`text-sm font-bold mt-0.5 ${data.pnl >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                  {formatMoney(data.pnl)}
                </div>
                <div className="text-[10px] text-slate-500">{data.count} trades</div>
              </div>
            ))}
          </div>
        </div>

        {/* Топ инструменты */}
        <div className="rounded-2xl liquid-panel p-4 space-y-3 font-mono text-xs">
          <div className="font-sans font-semibold text-sm text-white">
            {lang === 'ru' ? 'Топ инструменты' : 'Top Instruments'}
          </div>
          {stats.topSymbols.length === 0 ? (
            <div className="text-slate-400 pt-2">
              {lang === 'ru' ? 'Добавьте первую сделку в разделе «Счета».' : 'Log your first trade in Accounts.'}
              <button
                type="button"
                onClick={onGoAccounts}
                className="block mt-2 text-sky-300 hover:underline cursor-pointer"
              >
                → {lang === 'ru' ? 'Перейти к счетам' : 'Go to Accounts'}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {stats.topSymbols.map((s) => (
                <div
                  key={s.symbol}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#050914]/70 px-3 py-2"
                >
                  <div>
                    <div className="text-white font-semibold">{s.symbol}</div>
                    <div className="text-[10px] text-slate-400">
                      {s.count} trades • WR {Math.round((s.wins / s.count) * 100)}%
                    </div>
                  </div>
                  <span className={s.pnl >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-400 font-bold'}>
                    {formatMoney(s.pnl)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}