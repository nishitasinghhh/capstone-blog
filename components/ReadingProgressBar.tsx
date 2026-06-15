'use client'

import { useEffect, useRef } from 'react'

/**
 * Thin fixed bar at the top of the viewport that fills left-to-right
 * as the user scrolls through the page. Updates via direct DOM mutation
 * on every scroll frame to avoid React re-renders.
 *
 * @returns A fixed-position progress indicator element.
 */
export default function ReadingProgressBar() {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const updateWidth = () => {
      const scrolled = window.scrollY
      const total = document.body.scrollHeight - window.innerHeight
      const pct = total > 0 ? (scrolled / total) * 100 : 0
      if (barRef.current) {
        barRef.current.style.width = `${pct}%`
      }
    }

    window.addEventListener('scroll', updateWidth, { passive: true })
    updateWidth()
    return () => window.removeEventListener('scroll', updateWidth)
  }, [])

  return (
    <div className="fixed top-0 left-0 z-[55] h-[3px] w-full bg-transparent">
      <div ref={barRef} className="bg-primary-500 h-full" style={{ width: '0%' }} />
    </div>
  )
}
