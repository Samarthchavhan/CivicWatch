'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MapPin, Clock, ExternalLink, Copy, Check, Hash, Building2, X } from 'lucide-react'
import type { CivicIssue, IssueStatus } from '@/lib/supabase'

interface IssueCardProps {
  issue: CivicIssue
}

interface ParsedDescription {
  reportTag: string | null
  kdmcId: string | null
  department: string | null
  actualDescription: string
}

const STATUS_DOT: Record<IssueStatus, string> = {
  RESOLVED: 'bg-emerald-400',
  IN_PROGRESS: 'bg-sky-400',
  OPEN: 'bg-rose-400',
}

const STATUS_TEXT: Record<IssueStatus, string> = {
  RESOLVED: 'text-emerald-400',
  IN_PROGRESS: 'text-sky-400',
  OPEN: 'text-rose-400',
}

const BRACKET_PATTERN = /^\s*\[([^\]]*)\]\s*([\s\S]*)$/

function parseDescription(description: string): ParsedDescription {
  const match = BRACKET_PATTERN.exec(description)
  if (!match) {
    return { reportTag: null, kdmcId: null, department: null, actualDescription: description.trim() }
  }

  const segments = match[1]
    .split('|')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)

  let reportTag: string | null = null
  let kdmcId: string | null = null
  const departmentParts: string[] = []

  for (const segment of segments) {
    if (reportTag === null && /^report\s*#?/i.test(segment)) {
      reportTag = segment
    } else if (kdmcId === null && /^kdmc/i.test(segment)) {
      kdmcId = segment
    } else {
      departmentParts.push(segment)
    }
  }

  const department = departmentParts.length > 0 ? departmentParts.join(' | ') : null
  const remainder = match[2].trim()

  if (reportTag === null && kdmcId === null && department === null) {
    return { reportTag: null, kdmcId: null, department: null, actualDescription: description.trim() }
  }

  return { reportTag, kdmcId, department, actualDescription: remainder }
}

export default function IssueCard({ issue }: IssueCardProps) {
  const [previewOpen, setPreviewOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const parsed = useMemo(() => parseDescription(issue.description), [issue.description])
  const coordinates = `${issue.latitude.toFixed(5)}, ${issue.longitude.toFixed(5)}`
  const hasMetadata = parsed.reportTag !== null || parsed.kdmcId !== null || parsed.department !== null

  const formattedDate = new Date(issue.created_at).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  const closePreview = useCallback(() => {
    setPreviewOpen(false)
  }, [])

  useEffect(() => {
    if (!previewOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewOpen(false)
      }
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [previewOpen])

  useEffect(() => {
    return () => {
      if (copyTimer.current) {
        clearTimeout(copyTimer.current)
      }
    }
  }, [])

  const handleCopy = async () => {
    let succeeded = false
    try {
      await navigator.clipboard.writeText(coordinates)
      succeeded = true
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = coordinates
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      try {
        succeeded = document.execCommand('copy')
      } catch {
        succeeded = false
      }
      document.body.removeChild(textarea)
    }

    if (!succeeded) return

    setCopied(true)
    if (copyTimer.current) {
      clearTimeout(copyTimer.current)
    }
    copyTimer.current = setTimeout(() => {
      setCopied(false)
    }, 2000)
  }

  return (
    <>
      <article className="bg-[#141416] border border-zinc-800 hover:border-zinc-700 transition rounded-xl overflow-hidden text-zinc-100 flex flex-col justify-between">
        <div>
          {issue.photo_url ? (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              aria-label={`Open ${issue.category} photo`}
              className="block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 focus-visible:ring-inset"
            >
              <img
                src={issue.photo_url}
                alt={issue.category}
                className="w-full h-44 object-cover border-b border-zinc-800 cursor-zoom-in"
              />
            </button>
          ) : null}

          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs font-medium px-2.5 py-0.5 rounded">
                {issue.category}
              </span>
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${STATUS_TEXT[issue.status]}`}>
                <span className={`h-2 w-2 rounded-full ${STATUS_DOT[issue.status]}`} />
                {issue.status}
              </span>
            </div>

            {hasMetadata ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {parsed.reportTag ? (
                  <span className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    <Hash className="h-3 w-3 shrink-0" />
                    {parsed.reportTag}
                  </span>
                ) : null}
                {parsed.kdmcId ? (
                  <span className="inline-flex items-center rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-300">
                    {parsed.kdmcId}
                  </span>
                ) : null}
                {parsed.department ? (
                  <span className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    <Building2 className="h-3 w-3 shrink-0" />
                    {parsed.department}
                  </span>
                ) : null}
              </div>
            ) : null}

            {parsed.actualDescription ? (
              <p className="text-sm text-zinc-200 leading-relaxed">{parsed.actualDescription}</p>
            ) : null}

            <div className="space-y-1.5">
              {issue.landmark ? (
                <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{issue.landmark}</span>
                </p>
              ) : null}
              <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>{formattedDate}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 bg-zinc-900/50 border-t border-zinc-800/80 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-xs font-mono text-zinc-400">{coordinates}</span>
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Coordinates copied' : 'Copy coordinates'}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          <a
            href={`https://www.google.com/maps?q=${issue.latitude},${issue.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-zinc-200 hover:text-white"
          >
            View Pin
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </article>

      {previewOpen && issue.photo_url ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${issue.category} photo preview`}
          onClick={closePreview}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={closePreview}
            aria-label="Close preview"
            className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={issue.photo_url}
            alt={issue.category}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[90vh] max-w-full rounded-lg border border-zinc-800 object-contain"
          />
        </div>
      ) : null}
    </>
  )
}