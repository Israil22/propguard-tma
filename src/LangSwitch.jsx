export default function LangSwitch({ lang, onToggleLang }) {
  const isRu = lang === 'ru'
  return (
    <button
      type="button"
      onClick={onToggleLang}
      title={isRu ? 'Switch to English' : 'Переключить на русский'}
      className="fixed bottom-4 right-4 z-50 liquid-panel border border-sky-300/30 bg-[#070d1d]/85 backdrop-blur-xl px-3.5 py-2 rounded-2xl font-mono text-xs font-semibold text-sky-200 hover:text-white hover:border-sky-300/60 transition cursor-pointer shadow-lg"
    >
      {isRu ? '🇷🇺 RU / EN' : '🇺🇸 EN / RU'}
    </button>
  )
}