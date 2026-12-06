'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Lock, ExternalLink, ArrowLeft, LogOut, Upload, Loader2, Sparkles, ImagePlus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { CivicIssue, IssueCategory, IssueStatus } from '@/lib/supabase'
import { getCivicIssues, updateCivicIssueStatus, uploadIssuePhoto } from '@/lib/db'

const ADMIN_PASSCODE = 'Sai@1234'
const AUTH_STORAGE_KEY = 'civicwatch_admin_auth'
const INSERT_CHUNK_SIZE = 50

const CATEGORIES: IssueCategory[] = ['Garbage', 'Pothole', 'Waterlogging', 'Streetlight', 'Other']
const STATUSES: IssueStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED']
const IMPORT_STATUS_OPTIONS: IssueStatus[] = ['RESOLVED', 'OPEN', 'IN_PROGRESS']

const STATUS_LABELS: Record<IssueStatus, string> = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN PROGRESS',
  RESOLVED: 'RESOLVED',
}

const STATUS_DOT_STYLES: Record<IssueStatus, string> = {
  OPEN: 'bg-rose-500',
  IN_PROGRESS: 'bg-sky-500',
  RESOLVED: 'bg-emerald-500',
}

const STATUS_TEXT_STYLES: Record<IssueStatus, string> = {
  OPEN: 'text-rose-400',
  IN_PROGRESS: 'text-sky-400',
  RESOLVED: 'text-emerald-400',
}

const ARCHIVE_PLACEHOLDER =
  'Civic Issue Report #36\n• Issue: Large-scale illegal dumping near the drain\n• Location: Near Nandivali Talav, Kalyan East (19.2215, 73.1368)\n• KDMC Reference: CN2026005652\n• Assigned Dept: SWM'

const FIELD_CLASSES =
  'w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60'

const LABEL_CLASSES = 'block font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500'

const HEADER_PATTERN = /Civic Issue Report\s*#\s*\d+/i
const ISSUE_LINE_PATTERN = /^[^\w\n]*Issue\s*:/i
const BODY_LINE_PATTERN = /^[^\w\n]*(?:Issue|Location|KDMC\s*Ref(?:erence)?|Assigned\s*Dept(?:artment)?)\s*:/i
const FIELD_LINE_PATTERN = /^[^\w\n]*[A-Za-z][A-Za-z .]{0,30}:\s*/
const COORD_PATTERN = /(-?\d{1,2}\.\d{4,})\s*°?\s*[NSns]?\s*,\s*(-?\d{1,3}\.\d{4,})\s*°?\s*[EWew]?/
const COORD_CLEAN_PATTERN =
  /\(?\s*(?:GPS|Coordinates?|Lat\s*\/?\s*Lng|Lat\s*\/?\s*Long)?\s*:?\s*(-?\d{1,2}\.\d{4,})\s*,\s*(-?\d{1,3}\.\d{4,})\s*\)?/gi

interface ParseOptions {
  defaultCategory: IssueCategory
  fallbackLatitude: number
  fallbackLongitude: number
}

interface ParsedReport {
  title: string
  category: IssueCategory
  description: string
  landmark: string | null
  latitude: number
  longitude: number
}

function readStoredAuth(): boolean {
  try {
    return window.localStorage.getItem(AUTH_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function writeStoredAuth(value: boolean): void {
  try {
    if (value) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, 'true')
    } else {
      window.localStorage.removeItem(AUTH_STORAGE_KEY)
    }
  } catch {
    return
  }
}

function formatDateTime(value: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  })
}

function parseCoordinate(value: string, min: number, max: number): number | null {
  const trimmed = value.trim()

  if (trimmed.length === 0) {
    return null
  }

  const parsed = Number(trimmed)

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null
  }

  return parsed
}

function isHeaderLine(line: string): boolean {
  if (HEADER_PATTERN.test(line)) {
    return true
  }

  return line.includes('🚨') && !BODY_LINE_PATTERN.test(line)
}

function splitIntoBlocks(raw: string): string[][] {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  const blocks: string[][] = []
  let current: string[] = []
  let hasBody = false
  let hasIssue = false
  let previousBlank = false

  const flush = () => {
    if (current.some((line) => line.trim().length > 0)) {
      blocks.push(current)
    }
    current = []
    hasBody = false
    hasIssue = false
  }

  for (const line of lines) {
    const blank = line.trim().length === 0
    const isIssueLine = ISSUE_LINE_PATTERN.test(line)

    if ((isHeaderLine(line) && hasBody) || (isIssueLine && hasIssue && previousBlank)) {
      flush()
    }

    if (BODY_LINE_PATTERN.test(line)) {
      hasBody = true
    }

    if (isIssueLine) {
      hasIssue = true
    }

    current.push(line)
    previousBlank = blank
  }

  flush()

  return blocks
}

function extractField(lines: string[], labelSource: string): string | null {
  const labelPattern = new RegExp('^[^\\w\\n]*' + labelSource + '\\s*:\\s*(.*)$', 'i')

  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(labelPattern)

    if (!match) {
      continue
    }

    const parts: string[] = []

    if (match[1].trim().length > 0) {
      parts.push(match[1].trim())
    }

    for (let next = index + 1; next < lines.length; next += 1) {
      const candidate = lines[next]

      if (candidate.trim().length === 0 || FIELD_LINE_PATTERN.test(candidate)) {
        break
      }

      parts.push(candidate.trim())
    }

    const joined = parts.join(' ').trim()

    return joined.length > 0 ? joined : null
  }

  return null
}

function fallbackIssueText(lines: string[]): string | null {
  const joined = lines
    .filter(
      (line) =>
        line.replace(/🚨/g, '').trim().length > 0 &&
        !HEADER_PATTERN.test(line) &&
        !FIELD_LINE_PATTERN.test(line)
    )
    .map((line) => line.replace(/🚨/g, '').trim())
    .join(' ')
    .trim()

  return joined.length > 0 ? joined : null
}

function cleanLandmark(value: string): string | null {
  const cleaned = value
    .replace(COORD_CLEAN_PATTERN, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s,|\-–:]+$/g, '')
    .trim()

  return cleaned.length > 0 ? cleaned : null
}

function detectCategory(text: string, fallback: IssueCategory): IssueCategory {
  const lower = text.toLowerCase()

  if (lower.includes('pothole')) {
    return 'Pothole'
  }

  if (lower.includes('waterlog') || lower.includes('drain')) {
    return 'Waterlogging'
  }

  if (/street\s?light|\blights?\b|lamp\s?post/.test(lower)) {
    return 'Streetlight'
  }

  return fallback
}

function parseBlock(lines: string[], index: number, options: ParseOptions): ParsedReport | null {
  const text = lines.join('\n')
  const titleMatch = text.match(/Civic Issue Report\s*#\s*(\d+)/i)
  const reportNumber = titleMatch ? titleMatch[1] : null
  const title = reportNumber ? `Civic Issue Report #${reportNumber}` : `Imported Report ${index + 1}`

  const issueText = extractField(lines, 'Issue') ?? fallbackIssueText(lines)

  if (!issueText) {
    return null
  }

  const locationText = extractField(lines, 'Location')
  const landmark = locationText ? cleanLandmark(locationText) : null
  const kdmcReference = extractField(lines, 'KDMC\\s*Ref(?:erence)?')
  const department = extractField(lines, 'Assigned\\s*Dept(?:artment)?')

  let latitude = options.fallbackLatitude
  let longitude = options.fallbackLongitude
  const coordMatch = text.match(COORD_PATTERN)

  if (coordMatch) {
    const parsedLatitude = Number.parseFloat(coordMatch[1])
    const parsedLongitude = Number.parseFloat(coordMatch[2])

    if (
      Number.isFinite(parsedLatitude) &&
      Number.isFinite(parsedLongitude) &&
      Math.abs(parsedLatitude) <= 90 &&
      Math.abs(parsedLongitude) <= 180
    ) {
      latitude = parsedLatitude
      longitude = parsedLongitude
    }
  }

  const tags: string[] = []

  if (reportNumber) {
    tags.push(`Report #${reportNumber}`)
  }

  if (kdmcReference) {
    tags.push(`KDMC Ref: ${kdmcReference}`)
  }

  if (department) {
    tags.push(department)
  }

  const prefix = tags.length > 0 ? `[${tags.join(' | ')}] ` : ''

  return {
    title,
    category: detectCategory(issueText, options.defaultCategory),
    description: `${prefix}${issueText}`,
    landmark,
    latitude,
    longitude,
  }
}

function parseCivicWatchArchive(raw: string, options: ParseOptions): ParsedReport[] {
  const reports: ParsedReport[] = []

  splitIntoBlocks(raw).forEach((lines, index) => {
    const report = parseBlock(lines, index, options)

    if (report) {
      reports.push(report)
    }
  })

  return reports
}

export default function AdminPage() {
  const [authChecked, setAuthChecked] = useState<boolean>(false)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false)
  const [passcode, setPasscode] = useState<string>('')
  const [authError, setAuthError] = useState<string | null>(null)

  const [issues, setIssues] = useState<CivicIssue[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState<number>(0)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const [rawText, setRawText] = useState<string>('')
  const [defaultCategory, setDefaultCategory] = useState<IssueCategory>('Garbage')
  const [defaultStatus, setDefaultStatus] = useState<IssueStatus>('RESOLVED')
  const [fallbackLat, setFallbackLat] = useState<string>('19.2215')
  const [fallbackLng, setFallbackLng] = useState<string>('73.1368')
  const [importing, setImporting] = useState<boolean>(false)
  const [importMessage, setImportMessage] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)

  useEffect(() => {
    setIsAuthenticated(readStoredAuth())
    setAuthChecked(true)
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      return
    }

    let cancelled = false

    const load = async () => {
      setLoading(true)
      setLoadError(null)

      try {
        const data = await getCivicIssues()
        if (!cancelled) {
          setIssues(data)
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : 'Failed to load issues.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [isAuthenticated, reloadKey])

  const fallbackLatitude = parseCoordinate(fallbackLat, -90, 90)
  const fallbackLongitude = parseCoordinate(fallbackLng, -180, 180)
  const fallbackValid = fallbackLatitude !== null && fallbackLongitude !== null

  const parsedReports: ParsedReport[] =
    fallbackLatitude !== null && fallbackLongitude !== null && rawText.trim().length > 0
      ? parseCivicWatchArchive(rawText, {
          defaultCategory,
          fallbackLatitude,
          fallbackLongitude,
        })
      : []

  const previewReports = parsedReports.slice(0, 2)

  const handleUnlock = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (passcode === ADMIN_PASSCODE) {
      writeStoredAuth(true)
      setAuthError(null)
      setPasscode('')
      setIsAuthenticated(true)
    } else {
      setAuthError('Incorrect passcode. Please try again.')
    }
  }

  const handleLock = () => {
    writeStoredAuth(false)
    setIsAuthenticated(false)
    setPasscode('')
    setAuthError(null)
    setIssues([])
    setLoadError(null)
    setActionError(null)
    setImportMessage(null)
    setImportError(null)
  }

  const handleStatusChange = async (issue: CivicIssue, newStatus: IssueStatus) => {
    if (issue.status === newStatus || updatingId === issue.id) {
      return
    }

    const previousStatus = issue.status

    setActionError(null)
    setUpdatingId(issue.id)
    setIssues((previous) =>
      previous.map((item) => (item.id === issue.id ? { ...item, status: newStatus } : item))
    )

    try {
      await updateCivicIssueStatus(issue.id, newStatus)
    } catch (error) {
      setIssues((previous) =>
        previous.map((item) => (item.id === issue.id ? { ...item, status: previousStatus } : item))
      )
      setActionError(error instanceof Error ? error.message : 'Failed to update status.')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleAttachPhoto = async (issue: CivicIssue, event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files && event.target.files[0] ? event.target.files[0] : null
    event.target.value = ''

    if (!selected || uploadingId === issue.id) {
      return
    }

    setActionError(null)
    setUploadingId(issue.id)

    try {
      const publicUrl = await uploadIssuePhoto(selected)
      const { error } = await supabase.from('civic_issues').update({ photo_url: publicUrl }).eq('id', issue.id)

      if (error) {
        throw new Error(`Failed to attach photo: ${error.message}`)
      }

      setIssues((previous) =>
        previous.map((item) => (item.id === issue.id ? { ...item, photo_url: publicUrl } : item))
      )
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Failed to attach photo.')
    } finally {
      setUploadingId(null)
    }
  }

  const handleImport = async () => {
    if (parsedReports.length === 0 || importing) {
      return
    }

    setImportMessage(null)
    setImportError(null)
    setImporting(true)

    const rows = parsedReports.map((report) => ({
      category: report.category,
      description: report.description,
      latitude: report.latitude,
      longitude: report.longitude,
      landmark: report.landmark,
      photo_url: null,
      status: defaultStatus,
    }))

    let insertedCount = 0

    try {
      for (let start = 0; start < rows.length; start += INSERT_CHUNK_SIZE) {
        const chunk = rows.slice(start, start + INSERT_CHUNK_SIZE)
        const { error } = await supabase.from('civic_issues').insert(chunk)

        if (error) {
          throw new Error(error.message)
        }

        insertedCount += chunk.length
      }

      setRawText('')
      setImportMessage(
        `Imported ${insertedCount} ${insertedCount === 1 ? 'report' : 'reports'} as ${STATUS_LABELS[defaultStatus]}.`
      )
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown error.'
      setImportError(`Imported ${insertedCount} of ${rows.length} reports before failing: ${reason}`)
    } finally {
      setImporting(false)
      setReloadKey((key) => key + 1)
    }
  }

  if (!authChecked) {
    return <div className="min-h-screen bg-[#0A0A0B]" />
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0A0B] px-4 text-zinc-100">
        <div className="w-full max-w-sm">
          <form
            onSubmit={handleUnlock}
            className="space-y-5 rounded-xl border border-zinc-800 bg-[#141416] p-6"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-950">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold leading-tight text-zinc-50">Admin Access</h1>
                <p className="text-xs text-zinc-500">Civic Watch — Municipal Admin Control</p>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="admin-passcode" className={LABEL_CLASSES}>
                Admin Passcode
              </label>
              <input
                id="admin-passcode"
                type="password"
                value={passcode}
                onChange={(event) => {
                  setPasscode(event.target.value)
                  setAuthError(null)
                }}
                autoComplete="current-password"
                autoFocus
                placeholder="Enter passcode"
                className={`${FIELD_CLASSES} py-2.5`}
              />
              {authError && (
                <p role="alert" className="text-sm text-red-400">
                  {authError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-zinc-100 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-zinc-950 transition hover:bg-white"
            >
              Unlock
            </button>
          </form>

          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 text-sm text-zinc-500 transition hover:text-zinc-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Feed
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100">
      <header className="border-b border-zinc-800/80">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
              Civic Watch — Municipal Admin Control
            </h1>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
              {issues.length} {issues.length === 1 ? 'report' : 'reports'} on record
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Feed
            </Link>
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-950 transition hover:bg-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        <section
          aria-label="WhatsApp archive importer"
          className="space-y-5 rounded-xl border border-zinc-800 bg-[#141416] p-5"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-50">WhatsApp Archive Importer</h2>
              <p className="mt-0.5 text-sm text-zinc-500">
                Paste copied channel messages. Reports are imported without photos; attach images afterwards from the
                list below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <label htmlFor="default-category" className={LABEL_CLASSES}>
                Default Category
              </label>
              <select
                id="default-category"
                value={defaultCategory}
                onChange={(event) => {
                  const next = CATEGORIES.find((item) => item === event.target.value)
                  if (next) {
                    setDefaultCategory(next)
                  }
                }}
                disabled={importing}
                className={FIELD_CLASSES}
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="default-status" className={LABEL_CLASSES}>
                Default Status
              </label>
              <select
                id="default-status"
                value={defaultStatus}
                onChange={(event) => {
                  const next = IMPORT_STATUS_OPTIONS.find((item) => item === event.target.value)
                  if (next) {
                    setDefaultStatus(next)
                  }
                }}
                disabled={importing}
                className={FIELD_CLASSES}
              >
                {IMPORT_STATUS_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {STATUS_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="fallback-lat" className={LABEL_CLASSES}>
                Fallback Latitude
              </label>
              <input
                id="fallback-lat"
                type="text"
                inputMode="decimal"
                value={fallbackLat}
                onChange={(event) => setFallbackLat(event.target.value)}
                disabled={importing}
                className={`${FIELD_CLASSES} font-mono`}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="fallback-lng" className={LABEL_CLASSES}>
                Fallback Longitude
              </label>
              <input
                id="fallback-lng"
                type="text"
                inputMode="decimal"
                value={fallbackLng}
                onChange={(event) => setFallbackLng(event.target.value)}
                disabled={importing}
                className={`${FIELD_CLASSES} font-mono`}
              />
            </div>
          </div>

          {!fallbackValid && (
            <p role="alert" className="text-xs text-red-400">
              Enter valid fallback coordinates (latitude between -90 and 90, longitude between -180 and 180).
            </p>
          )}

          <textarea
            value={rawText}
            onChange={(event) => {
              setRawText(event.target.value)
              setImportMessage(null)
              setImportError(null)
            }}
            placeholder={ARCHIVE_PLACEHOLDER}
            rows={10}
            disabled={importing}
            aria-label="Pasted WhatsApp messages"
            className={`${FIELD_CLASSES} resize-y font-mono text-xs leading-relaxed`}
          />

          {rawText.trim().length > 0 && fallbackValid && (
            <div className="space-y-3">
              <p className="font-mono text-xs text-zinc-300">
                Parsed {parsedReports.length} Civic Issue {parsedReports.length === 1 ? 'Report' : 'Reports'} ready to
                import
              </p>

              {parsedReports.length === 0 && (
                <p className="text-xs text-zinc-500">
                  No reports detected. Each report needs an Issue: line or plain description text.
                </p>
              )}

              {previewReports.map((report, index) => (
                <div key={`${report.title}-${index}`} className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-100">{report.title}</span>
                    <span className="rounded border border-zinc-700 bg-black/80 px-2 py-0.5 text-[11px] font-medium text-zinc-100">
                      {report.category}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-zinc-400">{report.description}</p>
                  <p className="text-xs text-zinc-500">{report.landmark ? report.landmark : 'No landmark detected'}</p>
                  <p className="font-mono text-xs tabular-nums text-zinc-400">
                    {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                  </p>
                </div>
              ))}

              {parsedReports.length > previewReports.length && (
                <p className="text-xs text-zinc-500">
                  and {parsedReports.length - previewReports.length} more not shown in the preview
                </p>
              )}
            </div>
          )}

          {importMessage && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-lg border border-emerald-800/60 bg-emerald-950/60 p-4 text-sm text-emerald-300"
            >
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0" />
              <p>{importMessage}</p>
            </div>
          )}

          {importError && (
            <div role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300">
              {importError}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              void handleImport()
            }}
            disabled={importing || parsedReports.length === 0}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 py-2.5 font-semibold text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {importing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
            {importing ? 'Importing...' : 'Import All Reports'}
          </button>
        </section>

        <section aria-label="All reports" className="space-y-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
            All Reports <span className="text-zinc-100">({issues.length})</span>
          </h2>

          {actionError && (
            <div role="alert" className="rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300">
              {actionError}
            </div>
          )}

          {loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="rounded-md border border-red-900/60 bg-zinc-900 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-red-300 transition hover:border-red-700"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="flex animate-pulse flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#141416] sm:flex-row"
                >
                  <div className="aspect-video w-full bg-zinc-800 sm:w-56" />
                  <div className="flex-1 space-y-3 p-4">
                    <div className="h-3 w-1/4 rounded bg-zinc-800" />
                    <div className="h-3 w-full rounded bg-zinc-800" />
                    <div className="h-3 w-2/3 rounded bg-zinc-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : issues.length === 0 && !loadError ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-[#141416] px-4 py-16 text-center">
              <p className="text-lg font-semibold text-zinc-200">No reports on record</p>
              <p className="mt-1 text-sm text-zinc-500">New citizen reports and imported archives will appear here.</p>
            </div>
          ) : (
            issues.map((issue) => {
              const mapsUrl = `https://www.google.com/maps?q=${issue.latitude},${issue.longitude}`
              const isUpdating = updatingId === issue.id
              const isUploading = uploadingId === issue.id

              return (
                <article
                  key={issue.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#141416] sm:flex-row"
                >
                  {issue.photo_url && (
                    <img
                      src={issue.photo_url}
                      alt={`${issue.category} issue`}
                      className="aspect-video w-full object-cover sm:w-56 sm:shrink-0"
                      loading="lazy"
                    />
                  )}

                  <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded border border-zinc-700 bg-black/80 px-2.5 py-1 text-xs font-medium text-zinc-100">
                        {issue.category}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_STYLES[issue.status]}`} />
                        <span
                          className={`font-mono text-[11px] font-semibold uppercase tracking-[0.15em] ${STATUS_TEXT_STYLES[issue.status]}`}
                        >
                          {STATUS_LABELS[issue.status]}
                        </span>
                      </div>
                    </div>

                    {issue.landmark && <p className="text-sm font-semibold text-zinc-100">{issue.landmark}</p>}

                    <p className="text-sm leading-relaxed text-zinc-300">{issue.description}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500">
                      <time dateTime={issue.created_at}>{formatDateTime(issue.created_at)}</time>
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 border-b border-zinc-100 pb-0.5 font-medium text-zinc-100 transition hover:border-zinc-500 hover:text-zinc-400"
                      >
                        <span className="font-mono tabular-nums">
                          {issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    </div>

                    <div className="space-y-3 border-t border-zinc-800 pt-3">
                      <div className="grid grid-cols-3 gap-2">
                        {STATUSES.map((status) => {
                          const active = issue.status === status
                          return (
                            <button
                              key={status}
                              type="button"
                              onClick={() => {
                                void handleStatusChange(issue, status)
                              }}
                              disabled={isUpdating}
                              aria-pressed={active}
                              className={`rounded-md border px-2 py-2 font-mono text-[10px] uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-60 sm:text-[11px] ${
                                active
                                  ? 'border-zinc-100 bg-zinc-100 font-semibold text-zinc-950'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                              }`}
                            >
                              {STATUS_LABELS[status]}
                            </button>
                          )
                        })}
                      </div>

                      <label
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 ${
                          isUploading ? 'pointer-events-none opacity-60' : ''
                        }`}
                      >
                        {isUploading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ImagePlus className="h-3.5 w-3.5" />
                        )}
                        {isUploading ? 'Uploading...' : 'Attach Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploading}
                          onChange={(event) => {
                            void handleAttachPhoto(issue, event)
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </article>
              )
            })
          )}
        </section>
      </main>
    </div>
  )
}