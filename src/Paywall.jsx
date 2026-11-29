import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import LangSwitch from './LangSwitch'

const API_BASE = import.meta.env.VITE_PAYMENT_API_URL || ''

export default function Paywall({
  t,
  lang,
  onToggleLang,
  userId,
  selectedPlanHint,
  onActivated,
  onLogout,
  onBack,
  isTg,
}) {
  const [loadingTrial, setLoadingTrial] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const [checkoutPlan, setCheckoutPlan] = useState(selectedPlanHint === 'pro' ? 'pro' : null)
  const [payMethod, setPayMethod] = useState('usdt_auto') // 'usdt_auto' | 'stars' | 'usdt_direct'
  const [payLoading, setPayLoading] = useState(false)
  const [payStatus, setPayStatus] = useState('')

  const [cryptoInvoice, setCryptoInvoice] = useState(null) // { payUrl, invoiceId }
  const [wallets, setWallets] = useState({ trc20: '', ton: '' })
  const [directNetwork, setDirectNetwork] = useState('TRC20')
  const [txHash, setTxHash] = useState('')
  const [copiedWallet, setCopiedWallet] = useState(false)

  useEffect(() => {
    fetch(`${API_BASE}/api/pay/wallets`)
      .then((r) => r.json())
      .then((data) => {
        setWallets({ trc20: data.trc20 || '', ton: data.ton || '' })
        if (!data.trc20 && data.ton) setDirectNetwork('TON')
      })
      .catch(() => {})
  }, [])

  async function handleStartTrial() {
    setLoadingTrial(true)
    setErrorMsg('')

    const trialEnds = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
    const { data, error } = await supabase
      .from('user_plans')
      .upsert(
        [
          {
            user_id: userId,
            plan: 'trial',
            slots_limit: 1,
            trial_ends_at: trialEnds,
          },
        ],
        { onConflict: 'user_id' }
      )
      .select()
      .single()

    setLoadingTrial(false)
    if (error) {
      setErrorMsg(error.message)
      return
    }
    if (data) onActivated(data)
  }

  async function refreshPlanFromDb() {
    const { data } = await supabase
      .from('user_plans')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()

    if (data && (data.plan === 'pro' || data.plan === 'slot')) {
      onActivated(data)
      return true
    }
    setPayStatus(
      lang === 'ru'
        ? 'Подписка пока не активна. Если вы уже оплатили — подождите 5 секунд и нажмите снова.'
        : 'Subscription is not active yet. If you already paid, wait 5 seconds and check again.'
    )
    return false
  }

  async function handleCreateCryptoInvoice(planKey) {
    setPayLoading(true)
    setPayStatus('')
    setCryptoInvoice(null)
    try {
      const res = await fetch(`${API_BASE}/api/pay/usdt-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, planKey }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create USDT invoice')

      setCryptoInvoice(data)
      window.open(data.payUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setPayStatus(err.message)
    } finally {
      setPayLoading(false)
    }
  }

  async function handleCheckCryptoInvoice() {
    if (!cryptoInvoice?.invoiceId || !checkoutPlan) return
    setPayLoading(true)
    setPayStatus('')
    try {
      const res = await fetch(`${API_BASE}/api/pay/check-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: cryptoInvoice.invoiceId,
          userId,
          planKey: checkoutPlan,
        }),
      })
      const data = await res.json()
      if (data.paid) {
        const activated = await refreshPlanFromDb()
        if (!activated) {
          setPayStatus(
            lang === 'ru'
              ? 'Оплата подтверждена! Обновите страницу.'
              : 'Payment confirmed! Please refresh.'
          )
        }
      } else {
        setPayStatus(
          lang === 'ru'
            ? 'Оплата ещё не поступила. Завершите перевод и нажмите проверку снова.'
            : 'Payment not received yet. Complete payment and check again.'
        )
      }
    } catch (err) {
      setPayStatus(err.message)
    } finally {
      setPayLoading(false)
    }
  }

  async function handlePayTelegramStars(planKey) {
    setPayLoading(true)
    setPayStatus('')
    try {
      const res = await fetch(`${API_BASE}/api/pay/telegram-stars`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, planKey }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create Stars invoice')

      const invoiceLink = data.invoiceUrl || data.invoiceLink
      if (!invoiceLink) throw new Error('Invoice link not returned by server')

      const openExternalFallback = () => {
        window.open(invoiceLink, '_blank', 'noopener,noreferrer')
        setPayStatus(
          lang === 'ru'
            ? 'Счёт от имени PropGuard открыт в Telegram. После оплаты нажмите «Проверить активацию».'
            : 'PropGuard invoice opened in Telegram. Click "Check Activation" after payment.'
        )
      }

      const tg = window?.Telegram?.WebApp
      if (tg && tg.initData && typeof tg.openInvoice === 'function') {
        try {
          tg.openInvoice(invoiceLink, (status) => {
            if (status === 'paid') {
              setTimeout(() => {
                refreshPlanFromDb()
              }, 1500)
            } else if (status === 'cancelled') {
              setPayStatus(lang === 'ru' ? 'Оплата отменена.' : 'Payment cancelled.')
            }
          })
        } catch {
          openExternalFallback()
        }
      } else {
        openExternalFallback()
      }
    } catch (err) {
      setPayStatus(err.message)
    } finally {
      setPayLoading(false)
    }
  }

  async function handleSubmitDirectClaim(e) {
    e.preventDefault()
    if (!txHash.trim()) return
    setPayLoading(true)
    setPayStatus('')
    try {
      const res = await fetch(`${API_BASE}/api/pay/direct-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          planKey: checkoutPlan,
          network: directNetwork,
          txHash: txHash.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error submitting claim')

      setPayStatus(
        lang === 'ru'
          ? 'Заявка с TxID отправлена! Доступ будет активирован после подтверждения транзакции в сети.'
          : 'TxID submitted! Access will be activated once the network transaction is confirmed.'
      )
      setTxHash('')
    } catch (err) {
      setPayStatus(err.message)
    } finally {
      setPayLoading(false)
    }
  }

  const activeWalletAddress = directNetwork === 'TRC20' ? wallets.trc20 : wallets.ton

  function copyAddress() {
    if (!activeWalletAddress) return
    navigator.clipboard.writeText(activeWalletAddress)
    setCopiedWallet(true)
    setTimeout(() => setCopiedWallet(false), 2000)
  }

  return (
    <div className="min-h-screen bg-transparent text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="liquid-btn w-8 h-8 rounded-xl font-mono font-bold text-xs flex items-center justify-center text-white">
              PG
            </div>
            <span className="font-semibold text-base text-white">PropGuard</span>
          </div>

          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="liquid-btn text-xs px-3 py-1.5 rounded-xl text-white font-semibold cursor-pointer"
              >
                {lang === 'ru' ? '← Вернуться в терминал' : '← Back to Terminal'}
              </button>
            )}

            {!isTg && (
              <button
                onClick={onLogout}
                className="liquid-panel text-xs px-3 py-1.5 rounded-xl text-slate-300 hover:text-white cursor-pointer"
              >
                {t?.logout || (lang === 'ru' ? 'Выйти' : 'Sign Out')}
              </button>
            )}
          </div>
        </div>

        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            {lang === 'ru' ? 'Выберите тариф PropGuard' : 'Choose Your PropGuard Plan'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300/80 max-w-xl mx-auto">
            {lang === 'ru'
              ? 'Защита проп-счетов от превышения дневной просадки, авто-закрытие по API и контроль MT5.'
              : 'Real-time daily drawdown protection, API auto-close & MT5 Expert Advisor guard.'}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200 font-mono text-center">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Free Trial */}
          <div className="rounded-2xl liquid-panel p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full border border-white/15 bg-white/5 text-slate-300">
                TRIAL • 3 DAYS
              </span>
              <div className="text-2xl font-bold text-white font-mono">$0</div>
              <p className="text-xs text-slate-300/80 leading-relaxed">
                {lang === 'ru'
                  ? 'Бесплатный тест на 3 дня для 1 активного счёта. Проверка MT5 и API защиты.'
                  : '3-day free trial for 1 active account. Test MT5 & API risk protection.'}
              </p>
            </div>

            <button
              onClick={handleStartTrial}
              disabled={loadingTrial}
              className="w-full py-2.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer transition"
            >
              {loadingTrial
                ? '...'
                : lang === 'ru'
                ? 'Запустить 3 дня бесплатно'
                : 'Start 3-Day Free Trial'}
            </button>
          </div>

          {/* 1 Slot Plan */}
          <div className="rounded-2xl liquid-panel border-sky-400/35 p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full border border-sky-400/30 bg-sky-500/15 text-sky-200">
                1 ACTIVE SLOT
              </span>
                <div className="text-2xl font-bold text-white font-mono">
                  $9.99 <span className="text-xs font-normal text-slate-400">/ 30d</span>
               </div>
              <p className="text-xs text-slate-300/80 leading-relaxed">
                {lang === 'ru'
                  ? '1 активный проп-счёт с возможностью менять пройденные/слитые счета через архив.'
                  : '1 active prop account slot with unlimited swaps via archive as you pass or fail.'}
              </p>
            </div>

            <button
              onClick={() => {
                setCheckoutPlan('slot')
                setCryptoInvoice(null)
                setPayStatus('')
              }}
              className="liquid-btn w-full py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
            >
              {lang === 'ru' ? 'Оплатить $9.99' : 'Select Slot ($9.99)'}
            </button>
          </div>

          {/* Pro Unlimited */}
          <div className="rounded-2xl liquid-panel border-indigo-400/45 bg-indigo-500/[0.06] p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full border border-indigo-400/35 bg-indigo-500/20 text-indigo-200">
                PRO UNLIMITED
              </span>
              <div className="text-2xl font-bold text-white font-mono">
               $29.99 <span className="text-xs font-normal text-slate-400">/ 30d</span>
            </div>
              <p className="text-xs text-slate-300/80 leading-relaxed">
                {lang === 'ru'
                  ? 'Безлимит активных счетов одновременно, приоритетный API-мониторинг и все функции.'
                  : 'Unlimited simultaneous active accounts, priority API auto-close & full access.'}
              </p>
            </div>

            <button
              onClick={() => {
                setCheckoutPlan('pro')
                setCryptoInvoice(null)
                setPayStatus('')
              }}
              className="liquid-btn w-full py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
            >
              {lang === 'ru' ? 'Оплатить Pro ($29.99)' : 'Select Pro ($29.99)'}
            </button>
          </div>
        </div>

        {/* Окно оплаты */}
        {checkoutPlan && (
          <div className="rounded-2xl liquid-panel border-sky-400/40 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="font-semibold text-sm text-white">
                  {checkoutPlan === 'pro'
                    ? 'PropGuard — Pro Unlimited ($29.99)'
                    : 'PropGuard — 1 Active Slot ($9.99)'}
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  {lang === 'ru'
                    ? 'Оплата оформляется официально от имени сервиса PropGuard'
                    : 'Official checkout under PropGuard'}
                </div>
              </div>
              <button
                onClick={() => setCheckoutPlan(null)}
                className="font-mono text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Выбор способа оплаты */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-xs">
              <button
                type="button"
                onClick={() => {
                  setPayMethod('usdt_auto')
                  setPayStatus('')
                }}
                className={`py-2 px-3 rounded-xl border text-left cursor-pointer transition ${
                  payMethod === 'usdt_auto'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-[#050914]/60 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="font-semibold">USDT (Crypto Pay)</div>
                <div className="text-[10px] opacity-80">
                  {lang === 'ru' ? 'Авто-активация' : 'Instant activation'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPayMethod('stars')
                  setPayStatus('')
                }}
                className={`py-2 px-3 rounded-xl border text-left cursor-pointer transition ${
                  payMethod === 'stars'
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                    : 'border-white/10 bg-[#050914]/60 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="font-semibold">Telegram Stars</div>
                <div className="text-[10px] opacity-80">
                  {checkoutPlan === 'pro' ? '1500 Stars' : '500 Stars'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPayMethod('usdt_direct')
                  setPayStatus('')
                }}
                className={`py-2 px-3 rounded-xl border text-left cursor-pointer transition ${
                  payMethod === 'usdt_direct'
                    ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
                    : 'border-white/10 bg-[#050914]/60 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="font-semibold">
                  {lang === 'ru' ? 'Прямой USDT' : 'Direct USDT'}
                </div>
                <div className="text-[10px] opacity-80">TRC20 / TON</div>
              </button>
            </div>

            {/* 1. USDT Crypto Pay */}
            {payMethod === 'usdt_auto' && (
              <div className="space-y-3 pt-1">
                <p className="text-xs text-slate-300/90">
                  {lang === 'ru'
                    ? 'Счёт выставляется в USDT от имени приложения PropGuard. После оплаты доступ откроется автоматически.'
                    : 'Invoice is issued in USDT under PropGuard. Access activates automatically after payment.'}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={payLoading}
                    onClick={() => handleCreateCryptoInvoice(checkoutPlan)}
                    className="liquid-btn px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  >
                    {payLoading
                      ? '...'
                      : lang === 'ru'
                      ? `Перейти к оплате $${checkoutPlan === 'pro' ? '29.99' : '9.99'} USDT`
                      : `Pay $${checkoutPlan === 'pro' ? '29.99' : '9.99'} USDT`}
                  </button>

                  {cryptoInvoice && (
                    <button
                      type="button"
                      disabled={payLoading}
                      onClick={handleCheckCryptoInvoice}
                      className="px-4 py-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-xs font-mono text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      {lang === 'ru' ? 'Я оплатил — проверить' : 'I have paid — Verify'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 2. Telegram Stars */}
            {payMethod === 'stars' && (
              <div className="space-y-3 pt-1">
                <p className="text-xs text-slate-300/90">
                  {lang === 'ru'
                    ? 'Оплата через официальный платёжный шлюз Telegram от имени бота PropGuard.'
                    : 'Official Telegram checkout powered by the PropGuard bot.'}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={payLoading}
                    onClick={() => handlePayTelegramStars(checkoutPlan)}
                    className="liquid-btn px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  >
                    {payLoading
                      ? '...'
                      : lang === 'ru'
                      ? `Оплатить в Telegram (${checkoutPlan === 'pro' ? '1500' : '500'} ★)`
                      : `Pay with Telegram Stars (${checkoutPlan === 'pro' ? '1500' : '500'} ★)`}
                  </button>

                  <button
                    type="button"
                    onClick={refreshPlanFromDb}
                    className="px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-xs font-mono text-slate-200 hover:text-white cursor-pointer"
                  >
                    {lang === 'ru' ? 'Проверить активацию' : 'Check Activation'}
                  </button>
                </div>
              </div>
            )}

            {/* 3. Прямой перевод USDT */}
            {payMethod === 'usdt_direct' && (
              <form onSubmit={handleSubmitDirectClaim} className="space-y-3 pt-1">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="text-slate-400">{lang === 'ru' ? 'Сеть:' : 'Network:'}</span>
                  {wallets.trc20 && (
                    <button
                      type="button"
                      onClick={() => setDirectNetwork('TRC20')}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                        directNetwork === 'TRC20'
                          ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                          : 'border-white/15 text-slate-400'
                      }`}
                    >
                      USDT (TRC20)
                    </button>
                  )}
                  {wallets.ton && (
                    <button
                      type="button"
                      onClick={() => setDirectNetwork('TON')}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                        directNetwork === 'TON'
                          ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                          : 'border-white/15 text-slate-400'
                      }`}
                    >
                      USDT (TON)
                    </button>
                  )}
                </div>

                {activeWalletAddress ? (
                  <div className="rounded-xl border border-white/15 bg-[#050914]/80 p-3 space-y-1.5 font-mono text-xs">
                    <div className="text-slate-400 text-[11px]">
                      {lang === 'ru'
                        ? `Переведите ровно $${checkoutPlan === 'pro' ? '29.99' : '9.99'} USDT (${directNetwork}) на адрес:`
                        : `Send exact $${checkoutPlan === 'pro' ? '29.99' : '9.99'} USDT (${directNetwork}) to:`}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-emerald-300 break-all">{activeWalletAddress}</span>
                      <button
                        type="button"
                        onClick={copyAddress}
                        className="shrink-0 px-2.5 py-1 rounded-lg border border-white/15 bg-white/5 text-[11px] text-white cursor-pointer"
                      >
                        {copiedWallet
                          ? lang === 'ru'
                            ? 'Скопировано'
                            : 'Copied'
                          : lang === 'ru'
                          ? 'Копировать'
                          : 'Copy'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-mono text-amber-300">
                    {lang === 'ru'
                      ? 'Адрес кошелька не настроен на сервере.'
                      : 'Wallet address is not configured on server.'}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder={
                      lang === 'ru'
                        ? 'Вставьте TxID / хэш транзакции после перевода...'
                        : 'Paste TxID / transaction hash after transfer...'
                    }
                    className="flex-1 rounded-xl border border-white/15 bg-[#050914]/75 px-3 py-2 text-xs font-mono text-white outline-none"
                  />
                  <button
                    type="submit"
                    disabled={payLoading}
                    className="liquid-btn px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  >
                    {lang === 'ru' ? 'Подтвердить перевод' : 'Submit TxID'}
                  </button>
                </div>
              </form>
            )}

            {payStatus && (
              <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-2.5 font-mono text-xs text-sky-200">
                {payStatus}
              </div>
            )}
          </div>
        )}
      </div>

      <LangSwitch lang={lang} onToggleLang={onToggleLang} />
    </div>
  )
  }