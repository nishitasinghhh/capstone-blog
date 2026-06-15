'use client'

import { useEffect, useRef, useState } from 'react'
import { Disclosure, DisclosureButton, DisclosurePanel } from '@headlessui/react'

interface TocItem {
  value: string
  url: string
  depth: number
}

interface TableOfContentsProps {
  toc: TocItem[]
  /** Shallowest heading level to include (default 2 = h2) */
  fromHeading?: number
  /** Deepest heading level to include (default 3 = h3) */
  toHeading?: number
}

/**
 * Sidebar TOC for desktop and collapsible dropdown for mobile.
 * Uses IntersectionObserver to highlight the currently visible section.
 * Anchor smooth-scroll is handled by `scroll-smooth` on <html> — no JS needed.
 *
 * @param toc - Flat heading array from Contentlayer's extractTocHeadings.
 * @param fromHeading - Minimum depth to include (inclusive).
 * @param toHeading - Maximum depth to include (inclusive).
 * @returns null when no qualifying headings exist.
 */
export default function TableOfContents({
  toc,
  fromHeading = 2,
  toHeading = 3,
}: TableOfContentsProps) {
  const [activeId, setActiveId] = useState<string>('')
  const observerRef = useRef<IntersectionObserver | null>(null)

  const filtered = toc.filter((item) => item.depth >= fromHeading && item.depth <= toHeading)

  useEffect(() => {
    if (filtered.length === 0) return

    const headingIds = filtered.map((item) => item.url.slice(1))

    // Track which headings are currently visible; pick the topmost one.
    const visibleSet = new Set<string>()

    observerRef.current = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleSet.add(entry.target.id)
          } else {
            visibleSet.delete(entry.target.id)
          }
        }
        // Maintain document order: first visible heading wins.
        const first = headingIds.find((id) => visibleSet.has(id))
        if (first) setActiveId(first)
      },
      { rootMargin: '-80px 0px -66% 0px', threshold: 0 }
    )

    for (const id of headingIds) {
      const el = document.getElementById(id)
      if (el) observerRef.current.observe(el)
    }

    return () => observerRef.current?.disconnect()
  }, [filtered])

  if (filtered.length === 0) return null

  const linkClass = (url: string) => {
    const id = url.slice(1)
    const base =
      'block truncate text-sm transition-colors duration-150 hover:text-primary-500 dark:hover:text-primary-400'
    const active = 'text-primary-500 dark:text-primary-400 font-medium'
    const inactive = 'text-gray-500 dark:text-gray-400'
    return `${base} ${activeId === id ? active : inactive}`
  }

  const indentClass = (depth: number) => (depth === 3 ? 'pl-3' : '')

  const tocList = (
    <ul className="space-y-2">
      {filtered.map((item) => (
        <li key={item.url} className={indentClass(item.depth)}>
          <a href={item.url} className={linkClass(item.url)}>
            {item.value}
          </a>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      {/* Mobile — collapsible, hidden on xl */}
      <div className="mb-6 xl:hidden">
        <Disclosure>
          <DisclosureButton className="flex w-full items-center justify-between rounded-md border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800">
            <span>On this page</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="ui-open:rotate-180 h-4 w-4 transition-transform duration-200"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </DisclosureButton>
          <DisclosurePanel className="mt-2 rounded-md border border-gray-200 px-4 py-3 dark:border-gray-700">
            {tocList}
          </DisclosurePanel>
        </Disclosure>
      </div>

      {/* Desktop — sticky sidebar, hidden below xl */}
      <aside
        aria-label="Table of contents"
        className="hidden xl:sticky xl:top-24 xl:block xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto"
      >
        <p className="mb-3 text-xs font-semibold tracking-wide text-gray-900 uppercase dark:text-gray-100">
          On this page
        </p>
        {tocList}
      </aside>
    </>
  )
}
