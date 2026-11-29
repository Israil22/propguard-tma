import AmbientBackground from './AmbientBackground'
import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import NewsCalendar from './NewsCalendar'
import LandingPage from './LandingPage'
import Paywall from './Paywall'
import LangSwitch from './LangSwitch'
import FloatingDock from './FloatingDock'
import OverviewPage from './OverviewPage'
import JournalPage from './JournalPage'
import { TRANSLATIONS, detectInitialLang } from './translations'

function isPlanActive(planRow) {
  if (!planRow) return false
  if (planRow.plan === 'pro' || planRow.plan === 'slot') return true
  if (planRow.plan === 'trial') {
    if (!planRow.trial_ends_at) return true
    return new Date(planRow.trial_ends_at).getTime() > Date.now()
  }
  return false
}

function getEffectiveSlotsLimit(planRow) {
  if (!planRow) return 0
  if (planRow.plan === 'pro') return 999
  return Math.max(1, Number(planRow.slots_limit || 1))
}

const PLATFORMS = [
  { id: 'mt5', label: 'MT5 (EA)', isApi: false },
  { id: 'upscale', label: 'Upscale API', isApi: true },
  { id: 'ctrader', label: 'cTrader Open API', isApi: true },
  { id: 'tradelocker', label: 'TradeLocker API', isApi: true },
  { id: 'matchtrader', label: 'Match-Trader API', isApi: true },
  { id: 'dxtrade', label: 'DXtrade API', isApi: true },
]

const PHASES = ['Phase 1', 'Phase 2', 'Funded', 'Instant']

function getNextPhase(currentPhase) {
  if (currentPhase === 'Phase 1') return 'Phase 2'
  if (currentPhase === 'Phase 2') return 'Funded'
  return 'Funded'
}

function formatSyncTime(isoString, lang) {
  if (!isoString) return lang === 'ru' ? 'ещё не синхронизировано' : 'not synced yet'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return lang === 'ru' ? 'нет данных' : 'no data'
  return date.toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export default function App() {
  const [lang, setLang] = useState(() => detectInitialLang())
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en

  const [session, setSession] = useState(null)
  const [tgUser, setTgUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  const [showLanding, setShowLanding] = useState(true)
  const [selectedPlanHint, setSelectedPlanHint] = useState(null)

  const [planRow, setPlanRow] = useState(null)
  const [planLoading, setPlanLoading] = useState(false)

  const [activeView, setActiveView] = useState('overview') // 'overview' | 'accounts' | 'analytics' | 'billing'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [authError, setAuthError] = useState('')

  const [accounts, setAccounts] = useState([])
  const [selectedAccountId, setSelectedAccountId] = useState(null)
  const [trades, setTrades] = useState([])
  const [allTrades, setAllTrades] = useState([])
  const [activeTab, setActiveTab] = useState('active')

  const [newPlatform, setNewPlatform] = useState('mt5')
  const [newPhase, setNewPhase] = useState('Phase 1')
  const [newAccName, setNewAccName] = useState('')
  const [newAccNumber, setNewAccNumber] = useState('')
  const [newApiServer, setNewApiServer] = useState('')
  const [newApiKey, setNewApiKey] = useState('')
  const [newApiSecret, setNewApiSecret] = useState('')
  const [newBalance, setNewBalance] = useState('10000')
  const [newMaxLoss, setNewMaxLoss] = useState('500')
  const [confirmSmallBalance, setConfirmSmallBalance] = useState(false)
  const [slotNotice, setSlotNotice] = useState('')

  const [limitModalMode, setLimitModalMode] = useState(null)
  const [editLimitValue, setEditLimitValue] = useState('')
  const [editBalanceValue, setEditBalanceValue] = useState('')
  const [limitEditError, setLimitEditError] = useState('')

  const [editApiKey, setEditApiKey] = useState('')
  const [editApiServer, setEditApiServer] = useState('')
  const [showApiKey, setShowApiKey] = useState(false)
  const [platformSavedMsg, setPlatformSavedMsg] = useState('')

  const [symbol, setSymbol] = useState('EURUSD')
  const [direction, setDirection] = useState('LONG')
  const [pnlInput, setPnlInput] = useState('')
  const [note, setNote] = useState('')

  const currentUserId = tgUser ? `tg_${tgUser.id}` : session?.user?.id || null
  const isApiPlatform = newPlatform !== 'mt5'
  const isUpscaleSelected = newPlatform === 'upscale'
  const isCtraderSelected = newPlatform === 'ctrader'

  function toggleLang() {
    setLang((prev) => (prev === 'en' ? 'ru' : 'en'))
  }

  useEffect(() => {
    const tg = window?.Telegram?.WebApp
    if (tg && tg.initDataUnsafe?.user) {
      tg.ready()
      tg.expand()
      setTgUser(tg.initDataUnsafe.user)
      setShowLanding(false)
      setAuthLoading(false)
      return
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (data.session) setShowLanding(false)
      setAuthLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession) setShowLanding(false)
    })

    return () => listener?.subscription?.unsubscribe()
  }, [])

  useEffect(() => {
    if (!currentUserId) {
      setPlanRow(null)
      return
    }

    async function loadPlan() {
      setPlanLoading(true)
      const { data } = await supabase
        .from('user_plans')
        .select('*')
        .eq('user_id', currentUserId)
        .maybeSingle()

      setPlanRow(data || null)
      setPlanLoading(false)
    }

    loadPlan()
  }, [currentUserId])

  useEffect(() => {
    if (!currentUserId || !isPlanActive(planRow)) return

    async function loadAccounts() {
      const { data, error } = await supabase
        .from('prop_accounts')
        .select('*')
        .eq('user_id', currentUserId)
        .order('created_at', { ascending: false })

      if (!error && data) {
        setAccounts(data)
        const activeList = data.filter((a) => !a.status || a.status === 'active')
        if (activeList.length > 0) {
          setSelectedAccountId((prev) =>
            activeList.some((a) => a.id === prev) ? prev : activeList[0].id
          )
        } else if (data.length > 0) {
          setSelectedAccountId(data[0].id)
        } else {
          setSelectedAccountId(null)
        }
      }
    }

    loadAccounts()
    const interval = setInterval(loadAccounts, 4000)
    return () => clearInterval(interval)
  }, [currentUserId, planRow])

  useEffect(() => {
    const current = accounts.find((a) => a.id === selectedAccountId)
    if (current) {
      setEditApiKey(current.api_key || '')
      setEditApiServer(current.api_server || '')
      setShowApiKey(false)
      setPlatformSavedMsg('')
      setLimitModalMode(null)
      setLimitEditError('')
    }
  }, [selectedAccountId])

  useEffect(() => {
    if (!selectedAccountId) {
      setTrades([])
      return
    }

    async function loadTrades() {
      const { data } = await supabase
        .from('trade_logs')
        .select('*')
        .eq('account_id', selectedAccountId)
        .order('created_at', { ascending: false })
        .limit(30)

      setTrades(data || [])
    }

    loadTrades()
  }, [selectedAccountId, accounts])

  useEffect(() => {
    if (!accounts.length) {
      setAllTrades([])
      return
    }
    const ids = accounts.map((a) => a.id)
    supabase
      .from('trade_logs')
      .select('*')
      .in('account_id', ids)
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data }) => {
        if (data) setAllTrades(data)
      })
  }, [accounts, trades])

  async function handleAuthSubmit(e) {
    e.preventDefault()
    setAuthError('')

    if (isSignUp) {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) setAuthError(error.message)
      else setAuthError(lang === 'ru' ? 'Проверьте почту для подтверждения.' : 'Check your email to confirm.')
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setAuthError(error.message)
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setSession(null)
    setAccounts([])
    setSelectedAccountId(null)
    setActiveView('overview')
    setShowLanding(true)
  }

  const activeAccounts = accounts.filter((a) => !a.status || a.status === 'active')
  const archivedAccounts = accounts.filter((a) => a.status && a.status !== 'active')
  const slotsLimit = getEffectiveSlotsLimit(planRow)
  const slotsUsed = activeAccounts.length

  async function handleAddAccount(e) {
    e.preventDefault()
    setSlotNotice('')

    if (!currentUserId) {
      setSlotNotice(
        lang === 'ru' ? 'Ошибка сессии: войдите в аккаунт заново.' : 'Session error: please sign in again.'
      )
      return
    }

    if (slotsUsed >= slotsLimit) {
      setSlotNotice(
        lang === 'ru'
          ? `Лимит слотов исчерпан (${slotsUsed}/${slotsLimit}). Перенесите счёт в архив или добавьте слот за $9.99/мес / Pro.`
          : `Active slot limit reached (${slotsUsed}/${slotsLimit}). Archive a finished account or add a $9.99/mo slot / Pro.`
      )
      return
    }

    const bal = Number(newBalance)
    const loss = Number(newMaxLoss)
    const cleanAccNum = newAccNumber.trim()
    const cleanKey = newApiKey.trim()
    const cleanServer = newApiServer.trim()

    if (!Number.isFinite(bal) || bal < 100) {
      setSlotNotice(
        lang === 'ru'
          ? 'Ошибка размера счёта: введите корректный баланс от $100 (например, 10000 или 50000).'
          : 'Invalid account size: enter a valid balance of at least $100 (e.g. 10000 or 50000).'
      )
      return
    }

    if (bal > 10000000) {
      setSlotNotice(
        lang === 'ru'
          ? 'Ошибка размера счёта: слишком большое значение баланса (максимум $10,000,000). Проверьте нули.'
          : 'Invalid account size: balance exceeds $10,000,000. Check for extra zeros.'
      )
      return
    }

    if (bal < 1000 && !confirmSmallBalance) {
      setSlotNotice(
        lang === 'ru'
          ? `Внимание: указан размер счёта $${bal} (меньше $1,000). Не забыли ли вы нолик (например, ${bal * 10})? Отметьте подтверждение ниже, если размер верный.`
          : `Warning: account size is $${bal} (under $1,000). Did you miss a zero (e.g. ${bal * 10})? Check confirmation below if this size is intentional.`
      )
      return
    }

    if (!Number.isFinite(loss) || loss <= 0) {
      setSlotNotice(
        lang === 'ru'
          ? 'Ошибка дневного лимита: укажите положительное число (например, 500).'
          : 'Invalid daily loss limit: enter a positive number (e.g. 500).'
      )
      return
    }

    if (loss >= bal) {
      setSlotNotice(
        lang === 'ru'
          ? `Ошибка дневного лимита: лимит просадки ($${loss}) не может быть больше или равен размеру счёта ($${bal}).`
          : `Invalid daily loss limit: daily cap ($${loss}) cannot be greater than or equal to account size ($${bal}).`
      )
      return
    }

    if (!isApiPlatform && !cleanAccNum) {
      setSlotNotice(
        lang === 'ru'
          ? 'Для MT5 укажите номер счёта (Login).'
          : 'Enter the MT5 account login number.'
      )
      return
    }

    if (isApiPlatform && !cleanKey) {
      setSlotNotice(
        lang === 'ru'
          ? 'Для подключения по API укажите API Key / Access Token.'
          : 'Enter an API Key / Access Token for API connection.'
      )
      return
    }

    if (isApiPlatform && !isUpscaleSelected && !isCtraderSelected && !cleanServer) {
      setSlotNotice(
        lang === 'ru'
          ? 'Укажите API Server / Broker URL.'
          : 'Enter the API Server / Broker URL.'
      )
      return
    }

    if (planRow?.plan === 'trial' && cleanAccNum) {
      const { data: used } = await supabase
        .from('trial_used_accounts')
        .select('account_number')
        .eq('account_number', cleanAccNum)
        .maybeSingle()

      if (used) {
        setSlotNotice(
          lang === 'ru'
            ? `Счёт #${cleanAccNum} уже участвовал в бесплатном тесте.`
            : `Account #${cleanAccNum} has already used a free trial.`
        )
        return
      }

      await supabase
        .from('trial_used_accounts')
        .upsert([{ account_number: cleanAccNum, used_by_user_id: currentUserId }])
    }

    const resolvedServer = isUpscaleSelected
      ? 'https://api.upscale.trade'
      : isCtraderSelected
      ? cleanServer || 'openapi.ctrader.com'
      : isApiPlatform
      ? cleanServer || null
      : null

    const { data, error } = await supabase
      .from('prop_accounts')
      .insert([
        {
          user_id: currentUserId,
          platform: newPlatform,
          phase: newPhase,
          limit_edit_used: false,
          name: newAccName.trim() || `${newPlatform.toUpperCase()} $${bal.toLocaleString()}`,
          account_number: cleanAccNum || null,
          api_server: resolvedServer,
          api_key: isApiPlatform ? cleanKey || null : null,
          api_secret: isApiPlatform && !isUpscaleSelected ? newApiSecret.trim() || null : null,
          auto_close_enabled: true,
          balance: bal,
          equity: bal,
          daily_pnl: 0,
          current_daily_pnl: 0,
          max_daily_loss: loss,
          is_locked: false,
          status: 'active',
        },
      ])
      .select()
      .single()

    if (!error && data) {
      setAccounts((prev) => [data, ...prev])
      setSelectedAccountId(data.id)
      setActiveTab('active')
      setNewAccName('')
      setNewAccNumber('')
      setNewApiServer('')
      setNewApiKey('')
      setNewApiSecret('')
      setConfirmSmallBalance(false)
    } else if (error) {
      setSlotNotice(error.message)
    }
  }

  function openLimitModal(acc, mode) {
    setLimitModalMode(mode)
    setEditLimitValue(String(acc.max_daily_loss || 500))
    setEditBalanceValue(String(acc.balance || 10000))
    setLimitEditError('')
  }

  async function handleSubmitLimitChange(e, acc) {
    e.preventDefault()
    setLimitEditError('')

    const nextLoss = Number(editLimitValue)
    const nextBal = Number(editBalanceValue)

    if (!Number.isFinite(nextBal) || nextBal < 100 || nextBal > 10000000) {
      setLimitEditError(
        lang === 'ru'
          ? 'Укажите корректный размер счёта (от $100 до $10,000,000).'
          : 'Enter a valid account size ($100 – $10,000,000).'
      )
      return
    }

    if (!Number.isFinite(nextLoss) || nextLoss <= 0 || nextLoss >= nextBal) {
      setLimitEditError(
        lang === 'ru'
          ? 'Дневной лимит должен быть больше $0 и меньше размера счёта.'
          : 'Daily loss limit must be > $0 and less than account size.'
      )
      return
    }

    if (limitModalMode === 'fix') {
      if (acc.limit_edit_used) {
        setLimitEditError(
          lang === 'ru'
            ? 'Лимит на исправление в этом этапе уже использован.'
            : 'One-time correction for this phase has already been used.'
        )
        return
      }

      const currentDaily = Number(acc.current_daily_pnl ?? acc.daily_pnl ?? 0)
      const stillBreached = currentDaily <= -nextLoss

      const { data, error } = await supabase
        .from('prop_accounts')
        .update({
          balance: nextBal,
          equity: nextBal,
          max_daily_loss: nextLoss,
          limit_edit_used: true,
          is_locked: stillBreached,
        })
        .eq('id', acc.id)
        .select()
        .single()

      if (!error && data) {
        setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data : a)))
        setLimitModalMode(null)
      } else if (error) {
        setLimitEditError(error.message)
      }
      return
    }

    if (limitModalMode === 'next_phase') {
      const nextPhaseLabel = getNextPhase(acc.phase || 'Phase 1')

      const { data, error } = await supabase
        .from('prop_accounts')
        .update({
          phase: nextPhaseLabel,
          balance: nextBal,
          equity: nextBal,
          max_daily_loss: nextLoss,
          daily_pnl: 0,
          current_daily_pnl: 0,
          is_locked: false,
          status: 'active',
          limit_edit_used: false,
        })
        .eq('id', acc.id)
        .select()
        .single()

      if (!error && data) {
        setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data : a)))
        setLimitModalMode(null)
      } else if (error) {
        setLimitEditError(error.message)
      }
    }
  }

  async function handleSavePlatformSettings(acc) {
    setPlatformSavedMsg('')
    const plat = acc.platform || 'mt5'
    const nextServer =
      plat === 'upscale'
        ? 'https://api.upscale.trade'
        : editApiServer.trim() || acc.api_server || null

    const { data, error } = await supabase
      .from('prop_accounts')
      .update({
        api_key: editApiKey.trim() || null,
        api_server: nextServer,
        sync_error: null,
      })
      .eq('id', acc.id)
      .select()
      .single()

    if (!error && data) {
      setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data : a)))
      setPlatformSavedMsg(lang === 'ru' ? 'Настройки подключения сохранены' : 'Connection settings saved')
    } else if (error) {
      setPlatformSavedMsg(error.message)
    }
  }

  async function handleToggleAutoClose(acc) {
    const nextVal = !acc.auto_close_enabled
    const { data, error } = await supabase
      .from('prop_accounts')
      .update({ auto_close_enabled: nextVal })
      .eq('id', acc.id)
      .select()
      .single()

    if (!error && data) {
      setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data : a)))
    }
  }

  async function handleSetAccountStatus(accId, nextStatus) {
    const { data, error } = await supabase
      .from('prop_accounts')
      .update({ status: nextStatus, is_locked: nextStatus !== 'active' })
      .eq('id', accId)
      .select()
      .single()

    if (!error && data) {
      setAccounts((prev) => prev.map((a) => (a.id === accId ? data : a)))
      setSlotNotice('')
    }
  }

  async function handleUnlockAccount(acc) {
    const { data, error } = await supabase
      .from('prop_accounts')
      .update({ is_locked: false, current_daily_pnl: 0, daily_pnl: 0 })
      .eq('id', acc.id)
      .select()
      .single()

    if (!error && data) {
      setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data : a)))
    }
  }

  async function handleAddTrade(e) {
    e.preventDefault()
    const currentAcc = accounts.find((a) => a.id === selectedAccountId)
    if (!currentAcc) return

    const pnlVal = parseFloat(pnlInput)
    if (Number.isNaN(pnlVal)) return

    const { data: tradeRow } = await supabase
      .from('trade_logs')
      .insert([
        {
          account_id: currentAcc.id,
          symbol: symbol.trim().toUpperCase() || 'EURUSD',
          direction,
          pnl: pnlVal,
          note: note.trim(),
        },
      ])
      .select()
      .single()

    if (tradeRow) {
      setTrades((prev) => [tradeRow, ...prev])
    }

    const nextDailyPnl = Number(((currentAcc.current_daily_pnl ?? currentAcc.daily_pnl ?? 0) + pnlVal).toFixed(2))
    const nextBalance = Number(((currentAcc.balance ?? 10000) + pnlVal).toFixed(2))
    const limitVal = Number(currentAcc.max_daily_loss || 500)
    const shouldLock = currentAcc.is_locked || nextDailyPnl <= -limitVal

    const { data: updatedAcc } = await supabase
      .from('prop_accounts')
      .update({
        balance: nextBalance,
        equity: nextBalance,
        daily_pnl: nextDailyPnl,
        current_daily_pnl: nextDailyPnl,
        is_locked: shouldLock,
      })
      .eq('id', currentAcc.id)
      .select()
      .single()

    if (updatedAcc) {
      setAccounts((prev) => prev.map((a) => (a.id === currentAcc.id ? updatedAcc : a)))
    }

    setPnlInput('')
    setNote('')
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-transparent text-slate-300 flex items-center justify-center font-mono text-xs">
        Loading PropGuard...
        <LangSwitch lang={lang} onToggleLang={toggleLang} />
      </div>
    )
  }

  if (!currentUserId) {
    if (showLanding) {
      return (
        <LandingPage
          t={t}
          lang={lang}
          onToggleLang={toggleLang}
          onLogin={() => {
            setSelectedPlanHint(null)
            setShowLanding(false)
          }}
          onStartPlan={(planKey) => {
            setSelectedPlanHint(planKey)
            setShowLanding(false)
          }}
        />
      )
    }

    return (
      <div className="min-h-screen bg-transparent text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl liquid-panel p-6">
          <div className="flex items-center justify-between mb-6">
            <button
              onClick={() => setShowLanding(true)}
              className="text-xs font-mono text-slate-300 hover:text-white cursor-pointer"
            >
              ← {lang === 'ru' ? 'На главную' : 'Landing'}
            </button>
          </div>

          <h1 className="text-xl font-bold mb-1 text-white">
            {isSignUp
              ? lang === 'ru'
                ? 'Создать аккаунт'
                : 'Create Account'
              : lang === 'ru'
              ? 'Вход в PropGuard'
              : 'Sign In to PropGuard'}
          </h1>
          <p className="text-xs text-slate-300/80 mb-5">
            {lang === 'ru'
              ? 'Управление проп-счетами, защита MT5 / API и журнал сделок.'
              : 'Prop account protection, MT5 / API guard & trade journal.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <input
              type="email"
              required
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#050914]/75 px-3 py-2 text-sm text-white outline-none focus:border-sky-400/60"
            />
            <input
              type="password"
              required
              placeholder={lang === 'ru' ? 'Пароль' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#050914]/75 px-3 py-2 text-sm text-white outline-none focus:border-sky-400/60"
            />

            {authError && <p className="text-xs text-rose-400 font-mono">{authError}</p>}

            <button
              type="submit"
              className="liquid-btn w-full py-2.5 rounded-xl text-white font-semibold text-xs cursor-pointer"
            >
              {isSignUp
                ? lang === 'ru'
                  ? 'Зарегистрироваться'
                  : 'Sign Up'
                : lang === 'ru'
                ? 'Войти'
                : 'Sign In'}
            </button>
          </form>

          <button
            onClick={() => setIsSignUp((v) => !v)}
            className="mt-4 w-full text-center text-xs text-slate-300/80 hover:text-white cursor-pointer"
          >
            {isSignUp
              ? lang === 'ru'
                ? 'Уже есть аккаунт? Войти'
                : 'Already have an account? Sign In'
              : lang === 'ru'
              ? 'Нет аккаунта? Регистрация'
              : 'Need an account? Sign Up'}
          </button>
        </div>

        <LangSwitch lang={lang} onToggleLang={toggleLang} />
      </div>
    )
  }

  if (planLoading) {
    return (
      <div className="min-h-screen bg-transparent text-slate-300 flex items-center justify-center font-mono text-xs">
        Checking subscription...
        <LangSwitch lang={lang} onToggleLang={toggleLang} />
      </div>
    )
  }

  if (!isPlanActive(planRow)) {
    return (
      <Paywall
        t={t}
        lang={lang}
        onToggleLang={toggleLang}
        userId={currentUserId}
        selectedPlanHint={selectedPlanHint}
        onActivated={(updatedPlan) => setPlanRow(updatedPlan)}
        onLogout={handleLogout}
        isTg={Boolean(tgUser)}
      />
    )
  }

  if (activeView === 'billing') {
    return (
      <Paywall
        t={t}
        lang={lang}
        onToggleLang={toggleLang}
        userId={currentUserId}
        selectedPlanHint={selectedPlanHint}
        onActivated={(updatedPlan) => {
          setPlanRow(updatedPlan)
          setActiveView('overview')
        }}
        onBack={() => setActiveView('overview')}
        onLogout={handleLogout}
        isTg={Boolean(tgUser)}
      />
    )
  }

  const activeAcc =
    accounts.find((a) => a.id === selectedAccountId) || activeAccounts[0] || accounts[0] || null

  const currentPlatform = activeAcc?.platform || 'mt5'
  const currentPhase = activeAcc?.phase || 'Phase 1'
  const dailyPnl = activeAcc ? Number(activeAcc.current_daily_pnl ?? activeAcc.daily_pnl ?? 0) : 0
  const maxLoss = activeAcc ? Number(activeAcc.max_daily_loss || 500) : 500
  const lossProgressPct = Math.min(100, Math.max(0, (Math.abs(Math.min(0, dailyPnl)) / maxLoss) * 100))

  const hasSyncError = Boolean(activeAcc?.sync_error)
  const hasSyncedOnce = Boolean(activeAcc?.last_synced_at)

  return (
    <div className="min-h-screen relative text-slate-100 flex flex-col">
      <AmbientBackground />
      <header className="h-14 border-b border-white/[0.09] bg-[#060b17]/75 backdrop-blur-xl px-4 flex items-center justify-between gap-3">
        <div
          onClick={() => setActiveView('overview')}
          className="flex items-center gap-3 cursor-pointer"
        >
          <div className="liquid-btn w-7 h-7 rounded-xl font-mono font-bold text-xs flex items-center justify-center text-white">
            PG
          </div>
          <span className="font-semibold text-sm tracking-tight text-white">PropGuard</span>
          <span className="hidden sm:inline-block font-mono text-[11px] px-2.5 py-0.5 rounded-full border border-sky-300/25 bg-sky-400/10 text-sky-200">
            {planRow?.plan === 'pro'
              ? 'PRO UNLIMITED'
              : `${(planRow?.plan || 'PLAN').toUpperCase()} • ${slotsUsed}/${slotsLimit} SLOTS`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline font-mono text-xs text-slate-300/80 mr-1">
            {tgUser ? `@${tgUser.username || tgUser.first_name}` : session?.user?.email}
          </span>
          {!tgUser && (
            <button
              onClick={handleLogout}
              className="liquid-panel text-xs px-3 py-1 rounded-xl text-slate-300 hover:text-white cursor-pointer"
            >
              {t.logout}
            </button>
          )}
        </div>
      </header>

      {activeView === 'overview' && (
        <main className="flex-1">
          <OverviewPage
            accounts={accounts}
            allTrades={allTrades}
            lang={lang}
            onGoAccounts={() => setActiveView('accounts')}
          />
        </main>
      )}

      {activeView === 'analytics' && (
        <main className="flex-1">
          <JournalPage accounts={accounts} allTrades={allTrades} lang={lang} />
        </main>
      )}

      {activeView === 'accounts' && (
        <main className="flex-1 pb-24 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
          <section className="lg:col-span-3 p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs uppercase tracking-wider text-slate-300">
                {lang === 'ru' ? 'Проп-счета' : 'Prop Accounts'}
              </h2>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {planRow?.plan === 'pro' ? `${slotsUsed} / ∞` : `${slotsUsed} / ${slotsLimit}`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl liquid-panel text-xs font-mono">
              <button
                onClick={() => setActiveTab('active')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === 'active' ? 'liquid-btn text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lang === 'ru' ? `Активные (${activeAccounts.length})` : `Active (${activeAccounts.length})`}
              </button>
              <button
                onClick={() => setActiveTab('archive')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  activeTab === 'archive' ? 'liquid-btn text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lang === 'ru' ? `Архив (${archivedAccounts.length})` : `Archive (${archivedAccounts.length})`}
              </button>
            </div>

            <form onSubmit={handleAddAccount} className="rounded-2xl liquid-panel p-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newPlatform}
                  onChange={(e) => {
                    setNewPlatform(e.target.value)
                    setSlotNotice('')
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#050914]/85 px-2.5 py-1.5 text-xs font-mono text-sky-200 outline-none"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>

                <select
                  value={newPhase}
                  onChange={(e) => setNewPhase(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#050914]/85 px-2.5 py-1.5 text-xs font-mono text-indigo-200 outline-none"
                >
                  {PHASES.map((ph) => (
                    <option key={ph} value={ph}>
                      {ph}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                placeholder={
                  lang === 'ru'
                    ? 'Название (FTMO 100k, Funding Pips, Upscale...)'
                    : 'Label (FTMO 100k, Funding Pips, Upscale...)'
                }
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#050914]/70 px-2.5 py-1.5 text-xs text-white outline-none"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder={isApiPlatform ? (lang === 'ru' ? 'ID счёта' : 'Account ID') : (lang === 'ru' ? 'MT5 Логин' : 'MT5 Login')}
                  value={newAccNumber}
                  onChange={(e) => setNewAccNumber(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#050914]/70 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder={lang === 'ru' ? 'Лимит ($)' : 'Max Loss ($)'}
                  value={newMaxLoss}
                  onChange={(e) => {
                    setNewMaxLoss(e.target.value)
                    setSlotNotice('')
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#050914]/70 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                />
              </div>

              {!isApiPlatform && (
                <div className="rounded-xl border border-sky-400/20 bg-sky-500/10 p-2 text-[11px] text-sky-200/90 leading-snug">
                  {lang === 'ru'
                    ? 'Для MT5 (FTMO, Funding Pips, SpiceProp и др.) работает советник PropGuardEA.mq5 на графике терминала.'
                    : 'For MT5 accounts (FTMO, Funding Pips, SpiceProp, etc.), attach PropGuardEA.mq5 on a chart in MT5.'}
                </div>
              )}

              {isUpscaleSelected && (
                <div className="space-y-2 pt-1.5 border-t border-indigo-400/20">
                  <input
                    type="password"
                    placeholder={lang === 'ru' ? 'Upscale API Key (API and MCP)' : 'Upscale API Key (API and MCP)'}
                    value={newApiKey}
                    onChange={(e) => setNewApiKey(e.target.value)}
                    className="w-full rounded-xl border border-indigo-400/35 bg-[#050914]/80 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                  />
                  <div className="rounded-xl border border-indigo-400/20 bg-indigo-500/10 p-2 text-[11px] text-indigo-200/90 leading-snug">
                    {lang === 'ru'
                      ? 'Включите API Trading на счёте в Upscale. После активации действуют правила 60 сек и 30% консистентности.'
                      : 'Enable API Trading on this account in Upscale. Activating it enforces 60s hold & 30% consistency rules.'}
                  </div>
                </div>
              )}

              {isApiPlatform && !isUpscaleSelected && (
                <div className="space-y-2 pt-1 border-t border-white/10">
                  <input
                    type="text"
                    placeholder={
                      isCtraderSelected
                        ? 'openapi.ctrader.com / Host'
                        : lang === 'ru'
                        ? 'API Сервер / Broker URL'
                        : 'API Server / Broker URL'
                    }
                    value={newApiServer}
                    onChange={(e) => setNewApiServer(e.target.value)}
                    className="w-full rounded-xl border border-sky-400/25 bg-[#050914]/75 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                  />
                  <input
                    type="text"
                    placeholder={
                      isCtraderSelected
                        ? 'cTrader Access Token'
                        : 'API Key / Access Token'
                    }
                    value={newApiKey}
                    onChange={(e) => setNewApiKey(e.target.value)}
                    className="w-full rounded-xl border border-sky-400/25 bg-[#050914]/75 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                  />
                  {!isCtraderSelected && (
                    <input
                      type="password"
                      placeholder="API Secret / Password (optional)"
                      value={newApiSecret}
                      onChange={(e) => setNewApiSecret(e.target.value)}
                      className="w-full rounded-xl border border-sky-400/25 bg-[#050914]/75 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                    />
                  )}
                </div>
              )}

              <input
                type="number"
                step="0.01"
                placeholder={lang === 'ru' ? 'Размер счёта ($)' : 'Account Size ($)'}
                value={newBalance}
                onChange={(e) => {
                  setNewBalance(e.target.value)
                  setConfirmSmallBalance(false)
                  setSlotNotice('')
                }}
                className="w-full rounded-xl border border-white/15 bg-[#050914]/70 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
              />

              {Number(newBalance) > 0 && Number(newBalance) < 1000 && (
                <label className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2 text-[11px] text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmSmallBalance}
                    onChange={(e) => setConfirmSmallBalance(e.target.checked)}
                    className="mt-0.5 accent-amber-400"
                  />
                  <span>
                    {lang === 'ru'
                      ? `Подтверждаю размер счёта $${Number(newBalance)} (не забыл нолик)`
                      : `Confirm account size is $${Number(newBalance)} (no missing zero)`}
                  </span>
                </label>
              )}

              <button
                type="submit"
                className="liquid-btn w-full py-2 rounded-xl text-white font-semibold text-xs cursor-pointer"
              >
                {lang === 'ru' ? '+ Добавить счёт в слот' : '+ Add Account to Slot'}
              </button>
            </form>

            {slotNotice && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-200 leading-relaxed font-mono">
                {slotNotice}
              </div>
            )}

            <div className="space-y-2.5 overflow-y-auto max-h-[420px] pr-1">
              {(activeTab === 'active' ? activeAccounts : archivedAccounts).map((acc) => {
                const pnl = Number(acc.current_daily_pnl ?? acc.daily_pnl ?? 0)
                const isSelected = activeAcc?.id === acc.id
                const platLabel = (acc.platform || 'mt5').toUpperCase()
                return (
                  <div
                    key={acc.id}
                    onClick={() => setSelectedAccountId(acc.id)}
                    className={`rounded-2xl liquid-panel p-3.5 transition cursor-pointer ${
                      isSelected ? 'border-sky-400/50 bg-sky-500/[0.07]' : 'hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-white truncate">{acc.name}</span>
                      <span
                        className={`font-mono text-[10px] px-2 py-0.5 rounded-full ${
                          acc.is_locked
                            ? 'bg-rose-500/15 text-rose-300 border border-rose-400/30'
                            : 'bg-emerald-400/10 text-emerald-300 border border-emerald-300/25'
                        }`}
                      >
                        {acc.is_locked ? 'LOCKED' : acc.status || 'ACTIVE'}
                      </span>
                    </div>

                    <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                      {platLabel} • {acc.phase || 'Phase 1'} {acc.account_number ? `#${acc.account_number}` : ''}
                    </div>

                    <div className="mt-2 flex items-center justify-between font-mono text-xs tabular-nums">
                      <span className="text-slate-200">${Number(acc.balance || 0).toLocaleString()}</span>
                      <span className={pnl < 0 ? 'text-rose-400' : 'text-emerald-300'}>
                        {pnl >= 0 ? `+$${pnl.toFixed(2)}` : `-$${Math.abs(pnl).toFixed(2)}`}
                      </span>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-white/[0.08] flex items-center justify-between gap-1 text-[11px] font-mono">
                      {!acc.status || acc.status === 'active' ? (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSetAccountStatus(acc.id, 'passed')
                            }}
                            className="text-emerald-300 hover:underline cursor-pointer"
                          >
                            {lang === 'ru' ? 'Пройден' : 'Passed'}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleSetAccountStatus(acc.id, 'breached')
                            }}
                            className="text-rose-400 hover:underline cursor-pointer"
                          >
                            {lang === 'ru' ? 'Слит' : 'Breached'}
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSetAccountStatus(acc.id, 'active')
                          }}
                          className="text-slate-300 hover:text-white cursor-pointer"
                        >
                          {lang === 'ru' ? 'Вернуть в активные' : 'Restore Active'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="lg:col-span-5 p-4 flex flex-col gap-4">
            {activeAcc ? (
              <>
                <div className="rounded-2xl liquid-panel p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold text-base text-white">{activeAcc.name}</h2>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-sky-400/10 border border-sky-300/25 text-sky-200 uppercase">
                          {currentPlatform}
                        </span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-indigo-400/15 border border-indigo-300/30 text-indigo-200">
                          {currentPhase}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-slate-400">
                        {activeAcc.account_number ? `Account #${activeAcc.account_number}` : 'Connected Account'}
                        {activeAcc.api_server ? ` • ${activeAcc.api_server}` : ''}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!activeAcc.limit_edit_used ? (
                        <button
                          type="button"
                          onClick={() => openLimitModal(activeAcc, 'fix')}
                          className="font-mono text-[11px] px-2.5 py-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 cursor-pointer transition"
                        >
                          {lang === 'ru' ? 'Исправить лимит (1 шанс)' : 'Fix Limit (1 left)'}
                        </button>
                      ) : (
                        <span
                          title={
                            lang === 'ru'
                              ? 'Исправление лимита в этом этапе уже использовано. Новая настройка откроется после перехода на следующий этап.'
                              : 'Limit correction used for this phase. Unlocks again on next phase.'
                          }
                          className="font-mono text-[10px] px-2.5 py-1.5 rounded-xl border border-white/10 bg-white/5 text-slate-500"
                        >
                          {lang === 'ru' ? 'Лимит зафиксирован' : 'Limit Locked'}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => openLimitModal(activeAcc, 'next_phase')}
                        className="liquid-btn font-mono text-[11px] px-2.5 py-1.5 rounded-xl text-emerald-200 cursor-pointer"
                      >
                        {currentPhase === 'Funded'
                          ? lang === 'ru'
                            ? 'Обновить Funded'
                            : 'Update Funded'
                          : lang === 'ru'
                          ? `Этап пройден → ${getNextPhase(currentPhase)}`
                          : `Pass → ${getNextPhase(currentPhase)}`}
                      </button>

                      {activeAcc.is_locked && (
                        <button
                          onClick={() => handleUnlockAccount(activeAcc)}
                          className="liquid-btn font-mono text-[11px] px-2.5 py-1.5 rounded-xl text-amber-200 cursor-pointer"
                        >
                          {lang === 'ru' ? 'Снять блок' : 'Unlock'}
                        </button>
                      )}
                    </div>
                  </div>

                  {limitModalMode && (
                    <form
                      onSubmit={(e) => handleSubmitLimitChange(e, activeAcc)}
                      className="rounded-xl border border-indigo-400/35 bg-[#050914]/90 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-indigo-200">
                          {limitModalMode === 'fix'
                            ? lang === 'ru'
                              ? `Разовое исправление ошибки (${currentPhase}) — останется 0 попыток`
                              : `One-time error fix (${currentPhase}) — 0 attempts left after save`
                            : lang === 'ru'
                            ? `Переход на ${getNextPhase(currentPhase)}: задайте новые лимиты этапа`
                            : `Advance to ${getNextPhase(currentPhase)}: set new phase limits`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLimitModalMode(null)}
                          className="font-mono text-xs text-slate-400 hover:text-white cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-mono text-[10px] text-slate-400 mb-1">
                            {lang === 'ru' ? 'Размер счёта ($)' : 'Account Size ($)'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={editBalanceValue}
                            onChange={(e) => setEditBalanceValue(e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-[#091024] px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-[10px] text-slate-400 mb-1">
                            {lang === 'ru' ? 'Дневной лимит ($)' : 'Daily Max Loss ($)'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={editLimitValue}
                            onChange={(e) => setEditLimitValue(e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-[#091024] px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                          />
                        </div>
                      </div>

                      {limitEditError && (
                        <div className="font-mono text-[11px] text-rose-400">{limitEditError}</div>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setLimitModalMode(null)}
                          className="px-3 py-1.5 rounded-xl border border-white/15 text-xs font-mono text-slate-300 hover:text-white cursor-pointer"
                        >
                          {lang === 'ru' ? 'Отмена' : 'Cancel'}
                        </button>
                        <button
                          type="submit"
                          className="liquid-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                        >
                          {limitModalMode === 'fix'
                            ? lang === 'ru'
                              ? 'Сохранить исправление'
                              : 'Save Correction'
                            : lang === 'ru'
                            ? `Перейти на ${getNextPhase(currentPhase)}`
                            : `Confirm ${getNextPhase(currentPhase)}`}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-white/10 bg-[#050914]/70 p-3">
                      <div className="font-mono text-[10px] uppercase text-slate-400">{t.balance}</div>
                      <div className="mt-1 font-mono text-sm sm:text-base font-bold tabular-nums text-white">
                        ${Number(activeAcc.balance || 0).toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#050914]/70 p-3">
                      <div className="font-mono text-[10px] uppercase text-slate-400">{t.dailyPnl}</div>
                      <div
                        className={`mt-1 font-mono text-sm sm:text-base font-bold tabular-nums ${
                          dailyPnl < 0 ? 'text-rose-400' : 'text-emerald-300'
                        }`}
                      >
                        {dailyPnl >= 0 ? `+$${dailyPnl.toFixed(2)}` : `-$${Math.abs(dailyPnl).toFixed(2)}`}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#050914]/70 p-3">
                      <div className="font-mono text-[10px] uppercase text-slate-400">
                        {lang === 'ru' ? 'Лимит дня' : 'Daily Cap'}
                      </div>
                      <div className="mt-1 font-mono text-sm sm:text-base font-bold tabular-nums text-slate-200">
                        -${maxLoss.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between font-mono text-[11px] text-slate-300 mb-1.5 tabular-nums">
                      <span>{lang === 'ru' ? 'Расход дневного лимита' : 'Daily Loss Usage'}</span>
                      <span>{lossProgressPct.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900/90 border border-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-400 transition-all"
                        style={{ width: `${lossProgressPct}%` }}
                      />
                    </div>
                  </div>

                  {currentPlatform !== 'mt5' && (
                    <div
                      className={`rounded-xl border p-3 font-mono text-xs space-y-1 ${
                        hasSyncError
                          ? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                          : hasSyncedOnce
                          ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                          : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider">
                          {hasSyncError
                            ? lang === 'ru'
                              ? 'Ошибка API-синхронизации'
                              : 'API Sync Error'
                            : hasSyncedOnce
                            ? lang === 'ru'
                              ? 'API подключён и синхронизирован'
                              : 'API Connected & Synced'
                            : lang === 'ru'
                            ? 'Ожидание синхронизации воркера'
                            : 'Waiting for Worker Sync'}
                        </span>
                        <span className="text-[11px] tabular-nums opacity-90">
                          {lang === 'ru' ? 'Обновлено:' : 'Last sync:'}{' '}
                          {formatSyncTime(activeAcc.last_synced_at, lang)}
                        </span>
                      </div>
                      {hasSyncError && (
                        <div className="text-[11px] text-rose-300 break-words pt-0.5">
                          {activeAcc.sync_error}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {currentPlatform === 'mt5' && (
                  <div className="rounded-2xl liquid-panel border-sky-400/25 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs uppercase tracking-wider text-sky-200 font-semibold">
                        MT5 Expert Advisor Guard
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-sky-300/25 bg-sky-400/10 text-sky-200">
                        PropGuardEA.mq5
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/90 leading-relaxed">
                      {lang === 'ru'
                        ? 'Подходит для счетов на MT5 (FTMO, Funding Pips, SpiceProp и др.). Повесьте советник PropGuardEA.mq5 на график в терминале — он отслеживает просадку в реальном времени и блокирует торговлю при пробое лимита.'
                        : 'Designed for MT5 accounts (FTMO, Funding Pips, SpiceProp, etc.). Attach PropGuardEA.mq5 to a chart in MetaTrader 5 for real-time drawdown protection and lockout.'}
                    </p>
                  </div>
                )}

                {currentPlatform === 'upscale' && (
                  <div className="rounded-2xl liquid-panel border-indigo-400/30 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs uppercase tracking-wider text-indigo-200 font-semibold">
                          Upscale API & Rules Guard
                        </span>
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded-full border ${
                            activeAcc.api_key
                              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                              : 'border-amber-400/30 bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {activeAcc.api_key
                            ? lang === 'ru'
                              ? 'КЛЮЧ ПРИВЯЗАН'
                              : 'KEY LINKED'
                            : lang === 'ru'
                            ? 'НЕТ КЛЮЧА'
                            : 'NO KEY'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleAutoClose(activeAcc)}
                        className={`font-mono text-[11px] px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                          activeAcc.auto_close_enabled
                            ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                            : 'border-white/15 bg-white/5 text-slate-400'
                        }`}
                      >
                        {lang === 'ru'
                          ? `Авто-закрытие: ${activeAcc.auto_close_enabled ? 'ВКЛ' : 'ВЫКЛ'}`
                          : `Auto-Close: ${activeAcc.auto_close_enabled ? 'ON' : 'OFF'}`}
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={editApiKey}
                        onChange={(e) => setEditApiKey(e.target.value)}
                        placeholder={lang === 'ru' ? 'Вставьте API Key из Upscale...' : 'Paste Upscale API Key...'}
                        className="flex-1 rounded-xl border border-indigo-400/25 bg-[#050914]/80 px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-indigo-400/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((v) => !v)}
                        className="px-2.5 py-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-mono text-slate-300 hover:text-white cursor-pointer"
                      >
                        {showApiKey ? (lang === 'ru' ? 'Скрыть' : 'Hide') : lang === 'ru' ? 'Показать' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSavePlatformSettings(activeAcc)}
                        className="liquid-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                      >
                        {lang === 'ru' ? 'Обновить' : 'Save'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="rounded-xl border border-white/10 bg-[#050914]/65 px-3 py-2">
                        <div className="font-mono text-[10px] text-slate-400 uppercase">
                          {lang === 'ru' ? 'Правило удержания' : 'Hold Rule'}
                        </div>
                        <div className="font-mono text-xs text-indigo-200 mt-0.5">
                          {lang === 'ru' ? 'Мин. 60 сек на сделку' : 'Min 60s per trade'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[#050914]/65 px-3 py-2">
                        <div className="font-mono text-[10px] text-slate-400 uppercase">
                          {lang === 'ru' ? 'Консистентность' : 'Consistency'}
                        </div>
                        <div className="font-mono text-xs text-indigo-200 mt-0.5">
                          {lang === 'ru' ? 'Макс. 30% прибыли/день' : 'Max 30% profit/day'}
                        </div>
                      </div>
                    </div>

                    {platformSavedMsg && (
                      <div className="font-mono text-[11px] text-emerald-300">{platformSavedMsg}</div>
                    )}
                  </div>
                )}

                {currentPlatform !== 'mt5' && currentPlatform !== 'upscale' && (
                  <div className="rounded-2xl liquid-panel border-sky-400/25 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs uppercase tracking-wider text-sky-200 font-semibold">
                          {currentPlatform.toUpperCase()} API Guard
                        </span>
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded-full border ${
                            activeAcc.api_key
                              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                              : 'border-amber-400/30 bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {activeAcc.api_key
                            ? lang === 'ru'
                              ? 'ТОКЕН ЗАДАН'
                              : 'TOKEN SET'
                            : lang === 'ru'
                            ? 'НЕТ ТОКЕНА'
                            : 'NO TOKEN'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleAutoClose(activeAcc)}
                        className={`font-mono text-[11px] px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                          activeAcc.auto_close_enabled
                            ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                            : 'border-white/15 bg-white/5 text-slate-400'
                        }`}
                      >
                        {lang === 'ru'
                          ? `Авто-закрытие: ${activeAcc.auto_close_enabled ? 'ВКЛ' : 'ВЫКЛ'}`
                          : `Auto-Close: ${activeAcc.auto_close_enabled ? 'ON' : 'OFF'}`}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editApiServer}
                        onChange={(e) => setEditApiServer(e.target.value)}
                        placeholder="Server / API Host"
                        className="rounded-xl border border-white/15 bg-[#050914]/80 px-3 py-1.5 text-xs font-mono text-white outline-none"
                      />
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={editApiKey}
                        onChange={(e) => setEditApiKey(e.target.value)}
                        placeholder="Access Token / API Key"
                        className="rounded-xl border border-white/15 bg-[#050914]/80 px-3 py-1.5 text-xs font-mono text-white outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400 leading-snug">
                        {lang === 'ru'
                          ? 'Доступность API зависит от настроек конкретной проп-фирмы и брокера.'
                          : 'API availability depends on your prop firm and broker permissions.'}
                      </span>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowApiKey((v) => !v)}
                          className="px-2.5 py-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-mono text-slate-300 hover:text-white cursor-pointer"
                        >
                          {showApiKey ? (lang === 'ru' ? 'Скрыть' : 'Hide') : lang === 'ru' ? 'Показать' : 'Show'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSavePlatformSettings(activeAcc)}
                          className="liquid-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                        >
                          {lang === 'ru' ? 'Сохранить' : 'Save'}
                        </button>
                      </div>
                    </div>

                    {platformSavedMsg && (
                      <div className="font-mono text-[11px] text-emerald-300">{platformSavedMsg}</div>
                    )}
                  </div>
                )}

                <form onSubmit={handleAddTrade} className="rounded-2xl liquid-panel p-4 space-y-2.5">
                  <div className="font-mono text-xs uppercase text-slate-300">
                    {lang === 'ru' ? 'Записать сделку' : 'Log Trade'}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value)}
                      placeholder="EURUSD"
                      className="rounded-xl border border-white/15 bg-[#050914]/70 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                    />
                    <select
                      value={direction}
                      onChange={(e) => setDirection(e.target.value)}
                      className="rounded-xl border border-white/15 bg-[#050914]/70 px-2 py-1.5 text-xs font-mono text-white outline-none"
                    >
                      <option value="LONG">LONG</option>
                      <option value="SHORT">SHORT</option>
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={pnlInput}
                      onChange={(e) => setPnlInput(e.target.value)}
                      placeholder="PnL ($)"
                      className="rounded-xl border border-white/15 bg-[#050914]/70 px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={lang === 'ru' ? 'Заметка по сетапу...' : 'Setup note...'}
                      className="flex-1 rounded-xl border border-white/15 bg-[#050914]/70 px-2.5 py-1.5 text-xs text-white outline-none"
                    />
                    <button
                      type="submit"
                      className="liquid-btn px-4 py-1.5 rounded-xl text-white font-semibold text-xs cursor-pointer"
                    >
                      {lang === 'ru' ? 'Сохранить' : 'Save'}
                    </button>
                  </div>
                </form>

                <div className="rounded-2xl liquid-panel p-4 flex-1">
                  <div className="font-mono text-xs uppercase text-slate-300 mb-3">
                    {lang === 'ru' ? 'Последние сделки' : 'Recent Trades'}
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {trades.length === 0 ? (
                      <div className="text-xs text-slate-400 font-mono">
                        {lang === 'ru' ? 'Сделок пока нет' : 'No trades logged yet'}
                      </div>
                    ) : (
                      trades.map((tr) => {
                        const p = Number(tr.pnl || 0)
                        return (
                          <div
                            key={tr.id}
                            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#050914]/70 px-3 py-2 text-xs font-mono tabular-nums"
                          >
                            <div>
                              <span className="text-white font-semibold">{tr.symbol}</span>{' '}
                              <span className="text-slate-400">{tr.direction}</span>
                              {tr.note && <span className="text-slate-400 ml-2">• {tr.note}</span>}
                            </div>
                            <span className={p < 0 ? 'text-rose-400' : 'text-emerald-300'}>
                              {p >= 0 ? `+$${p.toFixed(2)}` : `-$${Math.abs(p).toFixed(2)}`}
                            </span>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl liquid-panel p-8 text-center text-xs font-mono text-slate-300">
                {lang === 'ru'
                  ? 'Добавьте счёт слева, чтобы запустить мониторинг риска.'
                  : 'Add an account on the left to start monitoring.'}
              </div>
            )}
          </section>

          <section className="lg:col-span-4 p-4">
            <NewsCalendar lang={lang} />
          </section>
        </main>
      )}

      <FloatingDock
        activeView={activeView}
        onSelectView={setActiveView}
        lang={lang}
        onToggleLang={toggleLang}
        userId={currentUserId}
        userLabel={tgUser ? `@${tgUser.username || tgUser.first_name}` : session?.user?.email}
        activeAccount={activeAcc}
      />
    </div>
  )
}