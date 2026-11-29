import { useEffect, useRef } from 'react'

export default function AmbientBackground() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    let animationFrameId
    let w = (canvas.width = window.innerWidth)
    let h = (canvas.height = window.innerHeight)
    let t = 0

    const mouse = { x: w * 0.5, y: h * 0.45, active: false }

    const handleResize = () => {
      w = canvas.width = window.innerWidth
      h = canvas.height = window.innerHeight
    }

    const handleMouseMove = (e) => {
      mouse.x = e.clientX
      mouse.y = e.clientY
      mouse.active = true
    }

    const handleMouseLeave = () => {
      mouse.active = false
    }

    window.addEventListener('resize', handleResize)
    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    window.addEventListener('mouseleave', handleMouseLeave)

    const particleCount = Math.min(85, Math.max(45, Math.floor((w * h) / 22000)))
    const particles = Array.from({ length: particleCount }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.55,
      vy: (Math.random() - 0.5) * 0.55,
      radius: Math.random() * 1.4 + 1.1,
    }))

    const draw = () => {
      t += 0.01

      // 1. Глубокая тёмная база
      ctx.fillStyle = '#03060f'
      ctx.fillRect(0, 0, w, h)

      // 2. Мягкое свечение за курсором
      if (mouse.active) {
        const cursorGlow = ctx.createRadialGradient(mouse.x, mouse.y, 10, mouse.x, mouse.y, 340)
        cursorGlow.addColorStop(0, 'rgba(56, 189, 248, 0.16)')
        cursorGlow.addColorStop(0.5, 'rgba(99, 102, 241, 0.07)')
        cursorGlow.addColorStop(1, 'transparent')
        ctx.fillStyle = cursorGlow
        ctx.fillRect(0, 0, w, h)
      }

      // 3. Волны северного сияния (из 3-го варианта)
      const waveConfigs = [
        { base: 0.44, amp1: 68, amp2: 32, freq1: 0.0035, freq2: 0.008, speed: 1, c1: 'rgba(56, 189, 248, 0.19)', c2: 'rgba(37, 99, 235, 0.04)' },
        { base: 0.53, amp1: 76, amp2: 36, freq1: 0.0042, freq2: 0.007, speed: -0.8, c1: 'rgba(99, 102, 241, 0.18)', c2: 'rgba(79, 70, 229, 0.03)' },
        { base: 0.62, amp1: 62, amp2: 28, freq1: 0.0038, freq2: 0.009, speed: 0.65, c1: 'rgba(16, 185, 129, 0.14)', c2: 'rgba(16, 185, 129, 0.02)' },
      ]

      waveConfigs.forEach((wc, idx) => {
        ctx.beginPath()
        ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 24) {
          const mousePull = mouse.active
            ? Math.exp(-Math.pow((x - mouse.x) / 260, 2)) * (mouse.y - h * wc.base) * 0.14
            : 0
          const y =
            h * wc.base +
            Math.sin(x * wc.freq1 + t * wc.speed + idx * 1.4) * wc.amp1 +
            Math.cos(x * wc.freq2 - t * 0.7 + idx) * wc.amp2 +
            mousePull
          ctx.lineTo(x, y)
        }
        ctx.lineTo(w, h)
        ctx.closePath()

        const grad = ctx.createLinearGradient(0, h * (wc.base - 0.18), 0, h)
        grad.addColorStop(0, wc.c1)
        grad.addColorStop(0.65, wc.c2)
        grad.addColorStop(1, 'transparent')
        ctx.fillStyle = grad
        ctx.fill()
      })

      // 4. Интерактивная нейросеть частиц поверх волн (из 2-го варианта)
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        p.x += p.vx
        p.y += p.vy

        if (p.x < 0 || p.x > w) p.vx *= -1
        if (p.y < 0 || p.y > h) p.vy *= -1

        // Нити к курсору мыши
        if (mouse.active) {
          const dxm = mouse.x - p.x
          const dym = mouse.y - p.y
          const distM = Math.hypot(dxm, dym)
          if (distM < 190) {
            const alpha = 0.42 * (1 - distM / 190)
            ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(mouse.x, mouse.y)
            ctx.stroke()
          }
        }

        // Связи между соседними узлами
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j]
          const dist = Math.hypot(p.x - p2.x, p.y - p2.y)
          if (dist < 135) {
            const alpha = 0.2 * (1 - dist / 135)
            ctx.strokeStyle = `rgba(129, 140, 248, ${alpha.toFixed(3)})`
            ctx.lineWidth = 0.8
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p2.x, p2.y)
            ctx.stroke()
          }
        }

        // Светящаяся точка узла
        ctx.fillStyle = 'rgba(186, 230, 253, 0.8)'
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
        ctx.fill()
      }

      animationFrameId = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      cancelAnimationFrame(animationFrameId)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseleave', handleMouseLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 -z-10 w-full h-full pointer-events-none"
    />
  )
}