import { useRef, useState } from 'react'
import SupportChatWidget from './SupportChatWidget'

function DockIconButton({ item, isActive, mouseX, onClick }) {
  const btnRef = useRef(null)
  const [hovered, setHovered] = useState(false)

  let scale = 1
  let lift = 0
  let spread = 0

  if (mouseX !== null && btnRef.current) {
    const rect = btnRef.current.getBoundingClientRect()
    const center = rect.left + rect.width / 2
    const distance = Math.abs(mouseX - center)
    const maxDist = 150

    if (distance < maxDist) {
      const factor = Math.cos((distance / maxDist) * (Math.PI / 2))
      scale = 1 + factor * 0.34
      lift = -factor * 10
      spread = factor * 7
    }
  }

  return (
    <div
      style={{
        marginLeft: `${spread.toFixed(1)}px`,
        marginRight: `${spread.toFixed(1)}px`,
        transition:
          mouseX === null
            ? 'margin 260ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'margin 65ms ease-out',
      }}
      className="relative flex flex-col items-center"
    >
      {hovered && (
        <div className="absolute -top-12 px-3 py-1 rounded-lg border border-white/20 bg-[#050914]/95 backdrop-blur-xl text-[11px] font-mono text-white whitespace-nowrap shadow-[0_8px_20px_rgba(0,0,0,0.65)] pointer-events-none z-50">
          {item.label}
        </div>
      )}

      <button
        ref={btnRef}
        type="button"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={onClick}
        style={{
          transform: `translateY(${lift.toFixed(1)}px) scale(${scale.toFixed(3)})`,
          transition:
            mouseX === null
              ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'transform 65ms ease-out',
        }}
        className={`relative w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer will-change-transform ${
          isActive
            ? 'bg-gradient-to-b from-sky-400/35 to-indigo-500/25 border border-sky-300/55 text-white shadow-[0_0_22px_rgba(56,189,248,0.4),inset_0_1px_0_rgba(255,255,255,0.45)]'
            : 'bg-white/[0.05] border border-white/12 text-slate-300 hover:text-white hover:bg-white/[0.14] hover:border-white/30'
        }`}
      >
        {item.icon}
        {isActive && (
          <span className="absolute -bottom-1.5 w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
        )}
      </button>
    </div>
  )
}

export default function FloatingDock({
  activeView,
  onSelectView,
  lang,
  onToggleLang,
  userId,
  userLabel,
  activeAccount,
  supportUrl = 'https://t.me/propguard_alert_bot',
}) {
  const [mouseX, setMouseX] = useState(null)
  const [supportOpen, setSupportOpen] = useState(false)

  const items = [
    {
      id: 'overview',
      label: lang === 'ru' ? 'Главная' : 'Overview',
      isActive: activeView === 'overview',
      onClick: () => onSelectView('overview'),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
    },
    {
      id: 'accounts',
      label: lang === 'ru' ? 'Счета' : 'Accounts',
      isActive: activeView === 'accounts',
      onClick: () => onSelectView('accounts'),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      ),
    },
    {
      id: 'analytics',
      label: lang === 'ru' ? 'Аналитика' : 'Analytics',
      isActive: activeView === 'analytics',
      onClick: () => onSelectView('analytics'),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
        </svg>
      ),
    },
    {
      id: 'billing',
      label: lang === 'ru' ? 'Оплата / Тариф' : 'Plan & Billing',
      isActive: activeView === 'billing',
      onClick: () => onSelectView('billing'),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
      ),
    },
  ]

  const utilityItems = [
    {
      id: 'support',
      label: lang === 'ru' ? 'Поддержка' : 'Support',
      isActive: supportOpen,
      onClick: () => setSupportOpen((v) => !v),
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
      ),
    },
    {
      id: 'lang',
      label: lang === 'ru' ? 'Язык: RU' : 'Language: EN',
      isActive: false,
      onClick: onToggleLang,
      icon: <span className="font-mono text-xs font-bold text-sky-200">{lang.toUpperCase()}</span>,
    },
  ]

  return (
    <>
      <SupportChatWidget
        isOpen={supportOpen}
        onClose={() => setSupportOpen(false)}
        lang={lang}
        userId={userId}
        userLabel={userLabel}
        activeAccount={activeAccount}
        supportTgUrl={supportUrl}
      />

      <div
        onMouseMove={(e) => setMouseX(e.clientX)}
        onMouseLeave={() => setMouseX(null)}
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-3xl border border-white/20 bg-[#081024]/55 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center gap-4 sm:gap-5 transition-all duration-300"
      >
        {items.map((item) => (
          <DockIconButton
            key={item.id}
            item={item}
            isActive={item.isActive}
            mouseX={mouseX}
            onClick={item.onClick}
          />
        ))}

        <div className="h-8 w-[1px] bg-gradient-to-b from-transparent via-white/25 to-transparent mx-2" />

        {utilityItems.map((item) => (
          <DockIconButton
            key={item.id}
            item={item}
            isActive={item.isActive}
            mouseX={mouseX}
            onClick={item.onClick}
          />
        ))}
      </div>
    </>
  )
}