import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SYNC_INTERVAL_MS = Number(process.env.SYNC_INTERVAL_MS || 5000)

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[PropGuard Worker] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

/**
 * Адаптер для Upscale API (https://api.upscale.trade)
 * Подтягивает баланс/эквити/открытые позиции и при необходимости закрывает позиции при пробое лимита.
 */
async function syncUpscaleAccount(acc) {
  const baseUrl = (acc.api_server || 'https://api.upscale.trade').replace(/\/+$/, '')
  const headers = {
    Authorization: `Bearer ${acc.api_key}`,
    'X-API-Key': acc.api_key,
    'Content-Type': 'application/json',
  }

  // 1. Получаем список или сводку счёта
  const query = acc.account_number ? `?accountId=${encodeURIComponent(acc.account_number)}` : ''
  const res = await fetch(`${baseUrl}/v1/accounts${query}`, { headers })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Upscale HTTP ${res.status}: ${errText.slice(0, 140) || res.statusText}`)
  }

  const payload = await res.json()
  const list = Array.isArray(payload) ? payload : payload?.accounts || payload?.data || [payload]

  const matched =
    list.find(
      (item) =>
        String(item?.id || item?.accountId || item?.login || '') === String(acc.account_number || '')
    ) || list[0]

  if (!matched) {
    throw new Error('Upscale account not found in API response')
  }

  const balance = Number(matched.balance ?? acc.balance ?? 0)
  const equity = Number(matched.equity ?? balance)
  const dayStart = Number(matched.dayStartBalance ?? acc.starting_day_balance ?? balance)
  const dailyPnl =
    matched.dailyPnl !== undefined
      ? Number(matched.dailyPnl)
      : Number((equity - dayStart).toFixed(2))

  return {
    balance,
    equity,
    dailyPnl,
    startingDayBalance: dayStart,
    closeAllPositions: async () => {
      const targetId = matched.id || matched.accountId || acc.account_number
      const closeRes = await fetch(`${baseUrl}/v1/accounts/${encodeURIComponent(targetId)}/close-all`, {
        method: 'POST',
        headers,
      })
      if (!closeRes.ok) {
        const txt = await closeRes.text().catch(() => '')
        throw new Error(`Upscale close-all failed (${closeRes.status}): ${txt.slice(0, 120)}`)
      }
    },
  }
}

/**
 * Универсальный адаптер для cTrader / TradeLocker / Match-Trader / DXtrade
 */
async function syncGenericRestAccount(acc) {
  if (!acc.api_server) {
    throw new Error(`Missing api_server for ${acc.platform}`)
  }

  const baseUrl = acc.api_server.startsWith('http')
    ? acc.api_server.replace(/\/+$/, '')
    : `https://${acc.api_server.replace(/\/+$/, '')}`

  const headers = {
    Authorization: `Bearer ${acc.api_key}`,
    'Content-Type': 'application/json',
  }

  const res = await fetch(`${baseUrl}/account`, { headers })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`${acc.platform.toUpperCase()} HTTP ${res.status}: ${errText.slice(0, 140) || res.statusText}`)
  }

  const data = await res.json()
  const balance = Number(data.balance ?? acc.balance ?? 0)
  const equity = Number(data.equity ?? balance)
  const dayStart = Number(data.dayStartBalance ?? acc.starting_day_balance ?? balance)
  const dailyPnl =
    data.dailyPnl !== undefined ? Number(data.dailyPnl) : Number((equity - dayStart).toFixed(2))

  return {
    balance,
    equity,
    dailyPnl,
    startingDayBalance: dayStart,
    closeAllPositions: async () => {
      await fetch(`${baseUrl}/positions/close-all`, { method: 'POST', headers })
    },
  }
}

async function processAccount(acc) {
  try {
    const metrics =
      acc.platform === 'upscale'
        ? await syncUpscaleAccount(acc)
        : await syncGenericRestAccount(acc)

    const maxLoss = Number(acc.max_daily_loss || 500)
    const breached = metrics.dailyPnl <= -maxLoss
    let isLocked = Boolean(acc.is_locked)

    if (breached && !isLocked) {
      console.warn(
        `[PropGuard ALERT] Account "${acc.name}" (${acc.platform}) breached daily cap: ${metrics.dailyPnl} <= -${maxLoss}`
      )
      if (acc.auto_close_enabled && typeof metrics.closeAllPositions === 'function') {
        try {
          await metrics.closeAllPositions()
          console.log(`[PropGuard GUARD] Auto-closed all positions for "${acc.name}"`)
        } catch (closeErr) {
          console.error(`[PropGuard GUARD ERROR] Failed auto-close for "${acc.name}":`, closeErr.message)
        }
      }
      isLocked = true
    }

    await supabase
      .from('prop_accounts')
      .update({
        balance: metrics.balance,
        equity: metrics.equity,
        daily_pnl: metrics.dailyPnl,
        current_daily_pnl: metrics.dailyPnl,
        starting_day_balance: metrics.startingDayBalance,
        is_locked: isLocked,
        last_synced_at: new Date().toISOString(),
        sync_error: null,
      })
      .eq('id', acc.id)
  } catch (err) {
    console.error(`[Sync Error] ${acc.name} (${acc.platform}):`, err.message)
    await supabase
      .from('prop_accounts')
      .update({
        last_synced_at: new Date().toISOString(),
        sync_error: err.message,
      })
      .eq('id', acc.id)
  }
}

async function runSyncLoop() {
  const { data: accounts, error } = await supabase
    .from('prop_accounts')
    .select('*')
    .neq('platform', 'mt5')
    .or('status.is.null,status.eq.active')

  if (error) {
    console.error('[PropGuard Worker] Failed to fetch accounts:', error.message)
    return
  }

  const readyAccounts = (accounts || []).filter((a) => Boolean(a.api_key))
  if (readyAccounts.length === 0) return

  await Promise.allSettled(readyAccounts.map((acc) => processAccount(acc)))
}

console.log(`[PropGuard Worker] Started. Polling API accounts every ${SYNC_INTERVAL_MS}ms...`)
runSyncLoop()
setInterval(runSyncLoop, SYNC_INTERVAL_MS)