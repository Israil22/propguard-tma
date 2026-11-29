import LangSwitch from './LangSwitch'

export default function LandingPage({ t, lang, onToggleLang, onLogin, onStartPlan }) {
  const isRu = lang === 'ru'
  const dict = t || {}

  return (
    <div className="min-h-screen midnight-bg text-slate-100 selection:bg-sky-400/30 selection:text-sky-100">
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#060b17]/70 border-b border-white/[0.09]">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="liquid-btn w-8 h-8 rounded-xl flex items-center justify-center font-mono font-bold text-xs text-white">
              PG
            </div>
            <div>
              <span className="font-semibold tracking-tight text-white">PropGuard</span>
              <span className="hidden sm:inline-block ml-2.5 text-[10px] font-mono uppercase tracking-widest text-slate-400">
                {dict.brandSub || (isRu ? 'ЗАЩИТА ПРОП-СЧЁТОВ' : 'PROP RISK ENGINE')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onLogin}
              className="text-xs font-medium px-3.5 py-2 rounded-xl text-slate-300 hover:text-white transition cursor-pointer"
            >
              {dict.login || (isRu ? 'Войти' : 'Sign In')}
            </button>
            <button
              type="button"
              onClick={() => onStartPlan('trial')}
              className="liquid-btn text-xs font-semibold px-4 py-2 rounded-xl text-white cursor-pointer"
            >
              {dict.startFree || (isRu ? 'Пробный тест' : 'Start Free')}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-14 space-y-12">
        <section className="rounded-3xl liquid-panel p-8 sm:p-10 space-y-5">
          <div className="inline-block font-mono text-[11px] px-3 py-1 rounded-full border border-sky-300/25 bg-sky-400/10 text-sky-200">
            {dict.heroBadge ||
              (isRu
                ? 'Контроль риска MT5 и проп-API в реальном времени'
                : 'Real-Time MT5 & Prop API Risk Guard')}
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            {dict.heroTitleLine1 ||
              (isRu ? 'Защити свой проп-счёт ' : 'Protect Your Prop Account ')}{' '}
            <span className="text-sky-300">
              {dict.heroTitleAccent ||
                (isRu ? 'от тильта и слива' : 'From Tilt & Breach')}
            </span>
          </h1>

          <p className="max-w-2xl text-sm sm:text-base text-slate-300/90 leading-relaxed">
            {dict.heroDesc ||
              (isRu
                ? 'PropGuard следит за дневным PnL, контролирует лимиты на счетах MT5 и API-платформах (включая Upscale), ведёт журнал сделок и показывает экономический календарь.'
                : 'PropGuard monitors daily drawdown across MT5 and supported Prop APIs (including Upscale), tracks trade logs, and displays key economic news.')}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onStartPlan('trial')}
              className="liquid-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
            >
              {dict.heroCtaPrimary ||
                (isRu ? 'Начать бесплатный тест (1 счёт)' : 'Start Free Trial (1 Account)')}
            </button>
            <button
              type="button"
              onClick={onLogin}
              className="liquid-panel px-5 py-3 rounded-2xl text-xs sm:text-sm font-medium text-slate-200 hover:text-white cursor-pointer"
            >
              {dict.heroCtaSecondary || (isRu ? 'Войти в аккаунт' : 'Sign In')}
            </button>
          </div>
        </section>
      </main>

      <LangSwitch lang={lang} onToggleLang={onToggleLang} />
    </div>
  )
}