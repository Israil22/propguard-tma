import { useEffect, useRef, useState } from 'react'

const API_BASE = import.meta.env.VITE_PAYMENT_API_URL || 'http://localhost:4000'

const BOT_COMMANDS = {
  ru: [
    { cmd: '/mt5', label: 'Настройка MT5 EA' },
    { cmd: '/upscale', label: 'Upscale API и правила' },
    { cmd: '/limits', label: 'Лимиты и авто-закрытие' },
    { cmd: '/billing', label: 'Оплата и слоты' },
    { cmd: '/ticket', label: 'Написать жалобу в поддержку' },
  ],
  en: [
    { cmd: '/mt5', label: 'MT5 EA Setup' },
    { cmd: '/upscale', label: 'Upscale API & Rules' },
    { cmd: '/limits', label: 'Limits & Auto-Close' },
    { cmd: '/billing', label: 'Billing & Slots' },
    { cmd: '/ticket', label: 'Submit Complaint to Support' },
  ],
}

function getBotReply(rawInput, lang) {
  const text = rawInput.trim().toLowerCase()
  const commands = BOT_COMMANDS[lang] || BOT_COMMANDS.en

  if (text === '/help' || text === 'помощь' || text === 'команды' || text === 'commands' || text === '/start') {
    return {
      matched: true,
      text:
        lang === 'ru'
          ? 'Выберите нужный раздел ниже или напишите свой вопрос:'
          : 'Choose a topic below or type your question:',
      options: commands,
    }
  }

  if (
    text.startsWith('/mt5') ||
    text.includes('mt5') ||
    text.includes('мт5') ||
    text.includes('советник') ||
    text.includes('webrequest') ||
    text.includes('ftmo')
  ) {
    return {
      matched: true,
      text:
        lang === 'ru'
          ? 'Подключение MT5 (FTMO, Funding Pips, SpiceProp и др.):\n1. Скопируйте PropGuardEA.mq5 в MQL5/Experts и скомпилируйте.\n2. В MT5 откройте Сервис → Настройки → Советники, включите «Разрешить WebRequest» и добавьте URL сервера PropGuard.\n3. Перетащите советник на любой график и укажите ваш номер счёта.'
          : 'MT5 Setup (FTMO, Funding Pips, SpiceProp, etc.):\n1. Put PropGuardEA.mq5 into MQL5/Experts and compile.\n2. In MT5 go to Tools → Options → Expert Advisors, enable "Allow WebRequest" and add the PropGuard server URL.\n3. Attach the EA to any chart and enter your account login.',
      options: [
        { cmd: '/help', label: lang === 'ru' ? '← Вернуться в меню' : '← Back to menu' },
        { cmd: '/ticket', label: lang === 'ru' ? 'Не помогло — написать жалобу' : 'Still need help — Submit ticket' },
      ],
    }
  }

  if (
    text.startsWith('/upscale') ||
    text.includes('upscale') ||
    text.includes('апскейл') ||
    text.includes('api') ||
    text.includes('апи') ||
    text.includes('60') ||
    text.includes('30%')
  ) {
    return {
      matched: true,
      text:
        lang === 'ru'
          ? 'Подключение Upscale API:\n1. В личном кабинете Upscale включите «API Trading» и скопируйте API Key.\n2. В PropGuard выберите платформу Upscale API, вставьте ключ и включите Авто-закрытие.\n3. Учитывайте правила Upscale после активации API: минимальное удержание сделки 60 секунд и правило консистентности не более 30% прибыли за день.'
          : 'Upscale API Setup:\n1. Enable "API Trading" in your Upscale dashboard and copy the API Key.\n2. In PropGuard select Upscale API, paste your key, and turn ON Auto-Close.\n3. Note Upscale rules once API is active: 60-second minimum trade duration and 30% daily consistency cap.',
      options: [
        { cmd: '/help', label: lang === 'ru' ? '← Вернуться в меню' : '← Back to menu' },
        { cmd: '/ticket', label: lang === 'ru' ? 'Не помогло — написать жалобу' : 'Still need help — Submit ticket' },
      ],
    }
  }

  if (
    text.startsWith('/limits') ||
    text.includes('лимит') ||
    text.includes('просадк') ||
    text.includes('закры') ||
    text.includes('этап') ||
    text.includes('phase') ||
    text.includes('limit')
  ) {
    return {
      matched: true,
      text:
        lang === 'ru'
          ? 'Контроль просадки и этапов:\n• При достижении дневного лимита убытка PropGuard автоматически закрывает позиции по API или блокирует торговлю в MT5.\n• Если вы ошиблись при вводе лимита, есть 1 кнопка «Исправить лимит (1 шанс)» на этап.\n• После прохождения фазы нажмите «Этап пройден → Phase 2 / Funded» — лимиты обновятся без траты нового слота.'
          : 'Drawdown & Phase Control:\n• When daily max loss is hit, PropGuard auto-closes API positions or locks MT5 trading.\n• You get 1 "Fix Limit" correction per phase if you made a typo.\n• After passing a stage, click "Pass → Phase 2 / Funded" to update limits without using a new slot.',
      options: [
        { cmd: '/help', label: lang === 'ru' ? '← Вернуться в меню' : '← Back to menu' },
        { cmd: '/ticket', label: lang === 'ru' ? 'Не помогло — написать жалобу' : 'Still need help — Submit ticket' },
      ],
    }
  }

  if (
    text.startsWith('/billing') ||
    text.includes('оплат') ||
    text.includes('тариф') ||
    text.includes('usdt') ||
    text.includes('stars') ||
    text.includes('слот') ||
    text.includes('подписк') ||
    text.includes('pay')
  ) {
    return {
      matched: true,
      text:
        lang === 'ru'
          ? 'Тарифы и оплата PropGuard:\n• Trial — 3 дня бесплатно для 1 счёта.\n• 1 Active Slot ($9.99 / 30 дн.) — 1 активный счёт с неограниченной заменой через архив.\n• Pro Unlimited ($29.99 / 30 дн.) — безлимит счетов одновременно.\nОплата работает автоматически через USDT (Crypto Pay), Telegram Stars и прямой перевод TRC20/TON.'
          : 'PropGuard Plans & Billing:\n• Trial — 3 days free for 1 account.\n• 1 Active Slot ($9.99 / 30d) — 1 active account with unlimited archive swaps.\n• Pro Unlimited ($29.99 / 30d) — unlimited simultaneous accounts.\nSupports instant USDT (Crypto Pay), Telegram Stars, and direct TRC20/TON.',
      options: [
        { cmd: '/help', label: lang === 'ru' ? '← Вернуться в меню' : '← Back to menu' },
        { cmd: '/ticket', label: lang === 'ru' ? 'Проблема с оплатой — жалобу' : 'Payment issue — Submit ticket' },
      ],
    }
  }

  if (
    text.startsWith('/ticket') ||
    text.includes('жалоб') ||
    text.includes('оператор') ||
    text.includes('человек') ||
    text.includes('ошибк') ||
    text.includes('баг') ||
    text.includes('не работает') ||
    text.includes('complaint') ||
    text.includes('human')
  ) {
    return {
      matched: false,
      forceTicket: true,
      text:
        lang === 'ru'
          ? 'Перевожу в режим обращения в поддержку. Напишите подробно вашу жалобу или проблему одним сообщением — я сразу передам её команде PropGuard.'
          : 'Switching to support ticket mode. Describe your complaint or issue in detail in your next message — I will forward it straight to the PropGuard team.',
      options: [],
    }
  }

  return {
    matched: false,
    forceTicket: false,
    text:
      lang === 'ru'
        ? 'Я не нашёл точного автоматического ответа на этот вопрос. Напишите вашу жалобу или опишите ситуацию подробно ниже — я отправлю её в службу поддержки, и мы разберёмся.'
        : 'I couldn’t find an exact automated answer for that. Please write your complaint or describe the issue below — I will send it directly to our support team.',
    options: [
      { cmd: '/help', label: lang === 'ru' ? 'Показать основные разделы' : 'Show main topics' },
    ],
  }
}

export default function SupportChatWidget({
  isOpen,
  onClose,
  lang,
  userId,
  userLabel,
  activeAccount,
  supportTgUrl = 'https://t.me/propguard_alert_bot',
}) {
  const initialCommands = BOT_COMMANDS[lang] || BOT_COMMANDS.en

  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome',
      sender: 'bot',
      text:
        lang === 'ru'
          ? 'Привет! Я бот-помощник PropGuard. Выберите нужный вариант ниже или напишите свой вопрос:'
          : 'Hi! I’m the PropGuard Assistant Bot. Choose an option below or type your question:',
      options: initialCommands,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ])
  const [input, setInput] = useState('')
  const [awaitingComplaint, setAwaitingComplaint] = useState(false)
  const [sendingTicket, setSendingTicket] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen])

  if (!isOpen) return null

  function appendMessage(sender, text, extra = {}) {
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        sender,
        text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        ...extra,
      },
    ])
  }

  async function submitTicketToSupport(complaintText) {
    setSendingTicket(true)
    const payload = {
      user_id: userId || 'guest',
      user_label: userLabel || 'Web/TG User',
      account_info: activeAccount
        ? `${activeAccount.name} (${activeAccount.platform || 'mt5'} #${activeAccount.account_number || 'N/A'})`
        : 'No active account',
      message: complaintText,
      lang,
      created_at: new Date().toISOString(),
    }

    try {
      const res = await fetch(`${API_BASE}/api/support/ticket`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }

      appendMessage(
        'bot',
        lang === 'ru'
          ? 'Ваша жалоба принята и отправлена в поддержку PropGuard! Мы проверим данные вашего счёта и свяжемся с вами в ближайшее время.'
          : 'Your complaint has been received and forwarded to PropGuard Support! We will review your account details and get back to you shortly.',
        {
          isTicketSuccess: true,
          options: [{ cmd: '/help', label: lang === 'ru' ? '← Вернуться в меню' : '← Back to menu' }],
        }
      )
    } catch (err) {
      console.error('Ticket send error:', err)
      appendMessage(
        'bot',
        lang === 'ru'
          ? 'Не удалось связаться с сервером поддержки (порт 4000). Проверьте, запущен ли node server/paymentServer.js.'
          : 'Failed to reach support server (port 4000). Check if node server/paymentServer.js is running.'
      )
    } finally {
      setSendingTicket(false)
      setAwaitingComplaint(false)
    }
  }

  async function handleSendText(rawText, displayLabel = null) {
    const clean = rawText.trim()
    if (!clean || sendingTicket) return

    appendMessage('user', displayLabel || clean)
    setInput('')

    if (awaitingComplaint && !clean.startsWith('/')) {
      await submitTicketToSupport(clean)
      return
    }

    const reply = getBotReply(clean, lang)

    setTimeout(() => {
      appendMessage('bot', reply.text, {
        options: reply.options || [],
      })
      if (!reply.matched || reply.forceTicket) {
        setAwaitingComplaint(true)
      } else {
        setAwaitingComplaint(false)
      }
    }, 200)
  }

  function handleFormSubmit(e) {
    e.preventDefault()
    handleSendText(input)
  }

  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[94vw] max-w-md rounded-3xl border border-sky-400/35 bg-[#060c1b]/94 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.2)] flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 bg-white/[0.03] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="relative w-8 h-8 rounded-xl liquid-btn flex items-center justify-center font-mono font-bold text-xs text-white">
            PG
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#060c1b]" />
          </div>
          <div>
            <div className="font-semibold text-xs text-white flex items-center gap-1.5">
              <span>{lang === 'ru' ? 'Поддержка PropGuard' : 'PropGuard Support'}</span>
              <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-sky-400/15 text-sky-300 border border-sky-400/25">
                BOT 24/7
              </span>
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              {awaitingComplaint
                ? lang === 'ru'
                  ? 'Ожидаю текст жалобы для отправки...'
                  : 'Waiting for complaint details...'
                : lang === 'ru'
                ? 'Онлайн • Быстрые ответы и приём жалоб'
                : 'Online • Instant answers & ticket desk'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={supportTgUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Telegram"
            className="px-2 py-1 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 font-mono text-[10px] text-sky-300 transition"
          >
            TG ↗
          </a>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg border border-white/10 bg-white/5 hover:bg-white/15 font-mono text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="p-3.5 h-80 overflow-y-auto space-y-3.5 text-xs">
        {messages.map((msg, idx) => {
          const isUser = msg.sender === 'user'
          const isLatestBotWithOptions =
            !isUser && Array.isArray(msg.options) && msg.options.length > 0 && idx === messages.length - 1

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 whitespace-pre-line leading-relaxed ${
                  isUser
                    ? 'liquid-btn text-white rounded-br-sm'
                    : msg.isTicketSuccess
                    ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-100 rounded-bl-sm'
                    : 'border border-white/12 bg-white/[0.06] text-slate-100 rounded-bl-sm'
                }`}
              >
                {msg.text}
              </div>

              {isLatestBotWithOptions && (
                <div className="mt-2 w-full max-w-[88%] flex flex-col gap-1.5">
                  {msg.options.map((opt) => (
                    <button
                      key={opt.cmd}
                      type="button"
                      onClick={() => handleSendText(opt.cmd, opt.label)}
                      className="w-full text-left px-3.5 py-2 rounded-xl border border-sky-400/30 bg-sky-500/10 hover:bg-sky-500/20 hover:border-sky-300/50 text-xs text-sky-100 flex items-center justify-between gap-2 transition cursor-pointer"
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[10px] text-sky-300/80">→</span>
                    </button>
                  ))}
                </div>
              )}

              <span className="font-mono text-[9px] text-slate-500 mt-1 px-1">
                {isUser ? (lang === 'ru' ? 'Вы' : 'You') : 'PropGuard Bot'} • {msg.time}
              </span>
            </div>
          )
        })}

        {awaitingComplaint && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 font-mono text-[11px] text-amber-200 flex items-center justify-between gap-2">
            <span>
              {lang === 'ru'
                ? 'Режим жалобы: следующее сообщение уйдёт в поддержку.'
                : 'Ticket mode: your next message goes to support.'}
            </span>
            <button
              type="button"
              onClick={() => setAwaitingComplaint(false)}
              className="text-[10px] underline text-amber-300 hover:text-white shrink-0 cursor-pointer"
            >
              {lang === 'ru' ? 'Отмена' : 'Cancel'}
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="p-2.5 border-t border-white/10 bg-[#040812]/90 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            awaitingComplaint
              ? lang === 'ru'
                ? 'Опишите вашу жалобу подробно...'
                : 'Describe your complaint in detail...'
              : lang === 'ru'
              ? 'Напишите сообщение...'
              : 'Type a message...'
          }
          className="flex-1 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-slate-400 outline-none focus:border-sky-400/50"
        />

        <button
          type="submit"
          disabled={!input.trim() || sendingTicket}
          className="liquid-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
        >
          {sendingTicket ? '...' : lang === 'ru' ? 'Отправить' : 'Send'}
        </button>
      </form>
    </div>
  )
}