import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import crypto from 'crypto'
import { createClient } from '@supabase/supabase-js'

const app = express()
app.use(cors())
app.use(express.json())

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN
const CRYPTO_PAY_TOKEN = process.env.CRYPTO_PAY_TOKEN
const PORT = Number(process.env.PAYMENT_PORT || 4000)

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const PLANS = {
  slot: {
    title: 'PropGuard — 1 Active Slot (30 days)',
    description: '1 active prop-trading account slot with real-time risk guard',
    usdPrice: '9.99',
    starsPrice: 500, // ~ $9.99 в Telegram Stars
    planType: 'slot',
    slotsLimit: 1,
  },
  pro: {
    title: 'PropGuard — Pro Unlimited (30 days)',
    description: 'Unlimited prop accounts, API auto-close & full risk analytics',
    usdPrice: '29.99',
    starsPrice: 1500, // ~ $29.99 в Telegram Stars
    planType: 'pro',
    slotsLimit: 999,
  },
}

// Активация тарифа в Supabase после подтверждённой оплаты
async function activateUserPlan(userId, planKey) {
  const cfg = PLANS[planKey] || PLANS.slot
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()

  const { data: existing } = await supabase
    .from('user_plans')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  const nextSlots =
    cfg.planType === 'pro'
      ? 999
      : Number(existing?.slots_limit || 0) + cfg.slotsLimit

  const { error } = await supabase.from('user_plans').upsert(
    [
      {
        user_id: userId,
        plan: cfg.planType,
        slots_limit: nextSlots,
        trial_ends_at: expiresAt,
      },
    ],
    { onConflict: 'user_id' }
  )

  if (error) {
    console.error('[Payment] Supabase upsert error:', error.message)
    throw error
  }
  console.log(`[Payment] Activated ${cfg.planType} for user ${userId}`)
}

// 1. Создание счёта в Telegram Stars (окно оплаты от имени бота PropGuard)
app.post('/api/pay/telegram-stars', async (req, res) => {
  try {
    const { userId, planKey } = req.body
    const cfg = PLANS[planKey]
    if (!userId || !cfg) return res.status(400).json({ error: 'Invalid userId or planKey' })
    if (!BOT_TOKEN) return res.status(500).json({ error: 'TELEGRAM_BOT_TOKEN not configured' })

    const payload = JSON.stringify({ userId, planKey })
    const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/createInvoiceLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: cfg.title,
        description: cfg.description,
        payload,
        currency: 'XTR',
        prices: [{ label: cfg.title, amount: cfg.starsPrice }],
      }),
    })

    const data = await tgRes.json()
    if (!data.ok) return res.status(400).json({ error: data.description })

    res.json({ invoiceUrl: data.result })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// 2. Создание счёта в USDT через Crypto Pay (@CryptoBot, от имени приложения PropGuard)
app.post('/api/pay/usdt-invoice', async (req, res) => {
  try {
    const { userId, planKey } = req.body
    const cfg = PLANS[planKey]
    if (!userId || !cfg) return res.status(400).json({ error: 'Invalid userId or planKey' })
    if (!CRYPTO_PAY_TOKEN) return res.status(500).json({ error: 'CRYPTO_PAY_TOKEN not configured' })

    const cpRes = await fetch('https://pay.crypt.bot/api/createInvoice', {
      method: 'POST',
      headers: {
        'Crypto-Pay-API-Token': CRYPTO_PAY_TOKEN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        asset: 'USDT',
        amount: cfg.usdPrice,
        description: cfg.title,
        payload: JSON.stringify({ userId, planKey }),
        allow_comments: false,
        allow_anonymous: true,
      }),
    })

    const data = await cpRes.json()
    if (!data.ok) return res.status(400).json({ error: data.error?.name || 'CryptoPay error' })

    res.json({
      payUrl: data.result.bot_invoice_url,
      invoiceId: data.result.invoice_id,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// 3. Webhook от @CryptoBot после оплаты USDT
app.post('/api/webhooks/cryptopay', async (req, res) => {
  try {
    const signature = req.headers['crypto-pay-api-signature']
    if (CRYPTO_PAY_TOKEN && signature) {
      const secret = crypto.createHash('sha256').update(CRYPTO_PAY_TOKEN).digest()
      const checkString = JSON.stringify(req.body)
      const hmac = crypto.createHmac('sha256', secret).update(checkString).digest('hex')
      if (hmac !== signature) return res.status(401).send('Invalid signature')
    }

    if (req.body?.update_type === 'invoice_paid') {
      const payload = JSON.parse(req.body.payload?.payload || '{}')
      if (payload.userId && payload.planKey) {
        await activateUserPlan(payload.userId, payload.planKey)
      }
    }
    res.sendStatus(200)
  } catch (err) {
    console.error('[CryptoPay Webhook Error]', err.message)
    res.sendStatus(500)
  }
})

// 4. Получение реквизитов прямых USDT-кошельков (запасной вариант)
app.get('/api/pay/wallets', (_req, res) => {
  res.json({
    trc20: process.env.USDT_TRC20_WALLET || '',
    ton: process.env.USDT_TON_WALLET || '',
  })
})

app.listen(PORT, () => {
  console.log(`[PropGuard Payment Server] Running on http://localhost:${PORT}`)
})
// 5. Ручная/авто проверка статуса счёта Crypto Pay с фронтенда
app.post('/api/pay/check-invoice', async (req, res) => {
  try {
    const { invoiceId, userId, planKey } = req.body
    if (!invoiceId || !userId || !planKey) {
      return res.status(400).json({ error: 'Missing parameters' })
    }
    if (!CRYPTO_PAY_TOKEN) {
      return res.status(500).json({ error: 'CRYPTO_PAY_TOKEN not configured' })
    }

    const cpRes = await fetch(
      `https://pay.crypt.bot/api/getInvoices?invoice_ids=${encodeURIComponent(invoiceId)}`,
      {
        headers: { 'Crypto-Pay-API-Token': CRYPTO_PAY_TOKEN },
      }
    )
    const data = await cpRes.json()
    const inv = data?.result?.items?.[0]

    if (inv && inv.status === 'paid') {
      await activateUserPlan(userId, planKey)
      return res.json({ paid: true })
    }

    res.json({ paid: false, status: inv?.status || 'active' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// 6. Заявка на подтверждение прямого перевода USDT (TRC20 / TON)
app.post('/api/pay/direct-claim', async (req, res) => {
  try {
    const { userId, planKey, network, txHash } = req.body
    if (!userId || !planKey || !txHash?.trim()) {
      return res.status(400).json({ error: 'Укажите хэш транзакции (TxID)' })
    }

    console.log(
      `[Direct USDT Claim] user=${userId} plan=${planKey} network=${network} tx=${txHash.trim()}`
    )

    // Уведомляем тебя в Telegram через бота PropGuard (если задан ADMIN_TG_ID в .env)
    const adminId = process.env.ADMIN_TG_ID
    if (BOT_TOKEN && adminId) {
      const cfg = PLANS[planKey] || PLANS.slot
      const text =
        `💸 Новая оплата USDT (прямой перевод)\n` +
        `Тариф: ${cfg.title} ($${cfg.usdPrice})\n` +
        `Сеть: ${network}\n` +
        `User ID: ${userId}\n` +
        `TxID: ${txHash.trim()}`

      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: adminId, text }),
      }).catch(() => {})
    }

    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})
let lastUpdateId = 0
async function pollTelegramStars() {
  if (!BOT_TOKEN) return
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${BOT_TOKEN}/getUpdates?offset=${lastUpdateId + 1}&timeout=20`
    )
    const data = await res.json()
    if (data.ok && Array.isArray(data.result)) {
      for (const upd of data.result) {
        lastUpdateId = Math.max(lastUpdateId, upd.update_id)

        if (upd.pre_checkout_query) {
          await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerPreCheckoutQuery`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pre_checkout_query_id: upd.pre_checkout_query.id,
              ok: true,
            }),
          })
        }

        const sp = upd.message?.successful_payment
        if (sp?.invoice_payload) {
          const parsed = JSON.parse(sp.invoice_payload)
          if (parsed.userId && parsed.planKey) {
            await activateUserPlan(parsed.userId, parsed.planKey)
          }
        }
      }
    }
  } catch (err) {
    console.error('[TG Poll Error]', err.message)
  } finally {
    setTimeout(pollTelegramStars, 1000)
  }
}
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[PropGuard Payment Server] Running on http://localhost:${PORT}`)
  pollTelegramStars()
})
app.post('/api/support/ticket', async (req, res) => {
  const { user_id, user_label, account_info, message, lang } = req.body || {}
  if (!message) return res.status(400).json({ error: 'Empty message' })

  // 1. Записываем в Supabase от имени service_role (без ошибок 403 RLS)
  if (typeof supabase !== 'undefined') {
    const { error: dbErr } = await supabase.from('support_tickets').insert([
      {
        user_id: user_id || 'guest',
        user_label: user_label || 'Web/TG User',
        account_info: account_info || 'No active account',
        message,
        lang: lang || 'ru',
      },
    ])
    if (dbErr) console.error('Supabase ticket insert error:', dbErr.message)
  }

  // 2. Отправляем уведомление тебе в Telegram
  const botToken = process.env.TELEGRAM_BOT_TOKEN
  const adminChatId = process.env.ADMIN_TG_ID || process.env.ADMIN_CHAT_ID

  if (botToken && adminChatId) {
    const text =
      `🆘 Новая жалоба / тикет PropGuard\n\n` +
      `👤 Пользователь: ${user_label || user_id}\n` +
      `📊 Счёт: ${account_info || 'Не выбран'}\n` +
      `💬 Сообщение:\n${message}`

    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: adminChatId, text }),
    })
    const tgData = await tgRes.json()
    console.log('📤 Telegram ticket result:', tgData.ok, tgData.description || '')
  }

  res.json({ ok: true })
})