'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import Link from 'next/link'
import {
  Lock,
  ExternalLink,
  ArrowLeft,
  LogOut,
  Upload,
  FileText,
  Loader2,
  ImagePlus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { CivicIssue, IssueCategory, IssueStatus } from '@/lib/supabase'
import { uploadIssuePhoto, getCivicIssues, updateCivicIssueStatus } from '@/lib/db'
import { parseWhatsAppExport } from '@/lib/whatsapp-parser'
import type { ParsedCivicReport } from '@/lib/whatsapp-parser'

const AUTH_KEY = 'civicwatch_admin_auth'
const ADMIN_PASSCODE = 'Sai@1234'
const DEFAULT_LAT = 19.2215
const DEFAULT_LNG = 73.1368
const INSERT_CHUNK_SIZE = 200

const CATEGORIES: IssueCategory[] = ['Garbage', 'Pothole', 'Waterlogging', 'Streetlight', 'Other']
const STATUSES: IssueStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED']

const CATEGORY_STYLES: Record<IssueCategory, string> = {
  Garbage: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  Pothole: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
  Waterlogging: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
  Streetlight: 'bg-yellow-500/10 text-yellow-300 border-yellow-500/30',
  Other: 'bg-zinc-500/10 text-zinc-300 border-zinc-500/30',
}

const STATUS_DOT: Record<IssueStatus, string> = {
  OPEN: 'bg-red-500',
  IN_PROGRESS: 'bg-amber-400',
  RESOLVED: 'bg-emerald-500',
}

const STATUS_TEXT: Record<IssueStatus, string> = {
  OPEN: 'text-red-300',
  IN_PROGRESS: 'text-amber-300',
  RESOLVED: 'text-emerald-300',
}

const STATUS_ACTIVE: Record<IssueStatus, string> = {
  OPEN: 'bg-red-500/15 border-red-500/60 text-red-200',
  IN_PROGRESS: 'bg-amber-400/15 border-amber-400/60 text-amber-200',
  RESOLVED: 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200',
}

const STATUS_LABEL: Record<IssueStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
}

const FIELD_CLASS =
  'w-full rounded-lg bg-[#0A0A0B] border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500'

type AuthState = 'checking' | 'locked' | 'unlocked'

interface Banner {
  kind: 'success' | 'error'
  text: string
}

function describeError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  return fallback
}

function toCoordinate(value: string, fallback: number): number {
  const parsed = parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export default function AdminPage() {
  const [authState, setAuthState] = useState<AuthState>('checking')
  const [passcode, setPasscode] = useState('')
  const [passcodeError, setPasscodeError] = useState('')

  const [issues, setIssues] = useState<CivicIssue[]>([])
  const [issuesLoading, setIssuesLoading] = useState(false)
  const [issuesError, setIssuesError] = useState('')

  const [defaultCategory, setDefaultCategory] = useState<IssueCategory>('Garbage')
  const [defaultStatus, setDefaultStatus] = useState<IssueStatus>('RESOLVED')
  const [fallbackLat, setFallbackLat] = useState(String(DEFAULT_LAT))
  const [fallbackLng, setFallbackLng] = useState(String(DEFAULT_LNG))
  const [rawText, setRawText] = useState('')
  const [importing, setImporting] = useState(false)
  const [importBanner, setImportBanner] = useState<Banner | null>(null)

  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null)
  const [photoUploadingId, setPhotoUploadingId] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let stored: string | null = null
    try {
      stored = window.localStorage.getItem(AUTH_KEY)
    } catch {
      stored = null
    }
    setAuthState(stored === 'true' ? 'unlocked' : 'locked')
  }, [])

  const loadIssues = useCallback(async () => {
    setIssuesLoading(true)
    setIssuesError('')
    try {
      const data = await getCivicIssues()
      setIssues(data)
    } catch (error) {
      setIssuesError(describeError(error, 'Could not load issues.'))
    } finally {
      setIssuesLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authState === 'unlocked') {
      void loadIssues()
    }
  }, [authState, loadIssues])

  const parsedReports = useMemo<ParsedCivicReport[]>(() => {
    if (!rawText.trim()) return []
    try {
      return parseWhatsAppExport(
        rawText,
        defaultCategory,
        defaultStatus,
        toCoordinate(fallbackLat, DEFAULT_LAT),
        toCoordinate(fallbackLng, DEFAULT_LNG)
      )
    } catch {
      return []
    }
  }, [rawText, defaultCategory, defaultStatus, fallbackLat, fallbackLng])

  const handleUnlock = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (passcode === ADMIN_PASSCODE) {
      try {
        window.localStorage.setItem(AUTH_KEY, 'true')
      } catch {
        setPasscodeError('Your browser blocked saving the session. Enable site storage and try again.')
        return
      }
      setPasscode('')
      setPasscodeError('')
      setAuthState('unlocked')
    } else {
      setPasscodeError('Incorrect passcode. Check it and try again.')
    }
  }

  const handleLock = () => {
    try {
      window.localStorage.removeItem(AUTH_KEY)
    } catch {
      setAuthState('locked')
    }
    setIssues([])
    setAuthState('locked')
  }

  const handleExportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      setRawText(text)
      setImportBanner(null)
    } catch (error) {
      setImportBanner({ kind: 'error', text: describeError(error, 'Could not read that file.') })
    } finally {
      input.value = ''
    }
  }

  const handleImportAll = async () => {
    if (parsedReports.length === 0 || importing) return
    setImporting(true)
    setImportBanner(null)
    try {
      const rows = parsedReports.map((report) => ({
        category: report.category,
        description: report.description.trim() ? report.description : report.title,
        latitude: report.latitude,
        longitude: report.longitude,
        landmark: report.landmark,
        status: report.status,
        photo_url: null as string | null,
      }))

      for (let start = 0; start < rows.length; start += INSERT_CHUNK_SIZE) {
        const chunk = rows.slice(start, start + INSERT_CHUNK_SIZE)
        const { error } = await supabase.from('civic_issues').insert(chunk)
        if (error) throw error
      }

      const count = rows.length
      const fresh = await getCivicIssues()
      setIssues(fresh)
      setRawText('')
      setImportBanner({
        kind: 'success',
        text: `Imported ${count} ${count === 1 ? 'report' : 'reports'} successfully.`,
      })
    } catch (error) {
      setImportBanner({ kind: 'error', text: describeError(error, 'Import failed. Nothing further was saved.') })
    } finally {
      setImporting(false)
    }
  }

  const setRowError = (id: string, message: string) => {
    setRowErrors((current) => {
      const next = { ...current }
      if (message) {
        next[id] = message
      } else {
        delete next[id]
      }
      return next
    })
  }

  const handleStatusChange = async (issue: CivicIssue, newStatus: IssueStatus) => {
    if (issue.status === newStatus || statusUpdatingId === issue.id) return
    setStatusUpdatingId(issue.id)
    setRowError(issue.id, '')
    try {
      await updateCivicIssueStatus(issue.id, newStatus)
      setIssues((current) =>
        current.map((item) => (item.id === issue.id ? { ...item, status: newStatus } : item))
      )
    } catch (error) {
      setRowError(issue.id, describeError(error, 'Could not update status.'))
    } finally {
      setStatusUpdatingId(null)
    }
  }

  const handleAttachPhoto = async (issue: CivicIssue, event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    setPhotoUploadingId(issue.id)
    setRowError(issue.id, '')
    try {
      const photoUrl = await uploadIssuePhoto(file)
      const { error } = await supabase.from('civic_issues').update({ photo_url: photoUrl }).eq('id', issue.id)
      if (error) throw error
      setIssues((current) =>
        current.map((item) => (item.id === issue.id ? { ...item, photo_url: photoUrl } : item))
      )
    } catch (error) {
      setRowError(issue.id, describeError(error, 'Could not attach photo.'))
    } finally {
      setPhotoUploadingId(null)
      input.value = ''
    }
  }

  if (authState === 'checking') {
    return (
      <main className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </main>
    )
  }

  if (authState === 'locked') {
    return (
      <main className="min-h-screen bg-[#0A0A0B] text-zinc-100 flex items-center justify-center px-4">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm rounded-2xl bg-[#141416] border border-zinc-800 p-8 space-y-6"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 border border-zinc-800">
              <Lock className="h-5 w-5 text-zinc-300" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Municipal admin</h1>
              <p className="text-sm text-zinc-500">Enter the passcode to continue.</p>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-passcode" className="text-sm text-zinc-400">
              Passcode
            </label>
            <input
              id="admin-passcode"
              type="password"
              autoFocus
              autoComplete="current-password"
              value={passcode}
              onChange={(event) => {
                setPasscode(event.target.value)
                setPasscodeError('')
              }}
              className={FIELD_CLASS}
            />
            {passcodeError && (
              <p className="flex items-start gap-2 text-sm text-red-400" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{passcodeError}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-900 hover:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-400 focus:ring-offset-2 focus:ring-offset-[#141416]"
          >
            Unlock dashboard
          </button>

          <Link
            href="/"
            className="flex items-center justify-center gap-2 text-sm text-zinc-500 hover:text-zinc-300"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Feed
          </Link>
        </form>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#0A0A0B] text-zinc-100">
      <header className="border-b border-zinc-800 bg-[#0A0A0B]/90 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Civic Watch — Municipal Admin Control</h1>
            <p className="text-sm text-zinc-500">
              {issuesLoading && issues.length === 0
                ? 'Loading issues…'
                : `${issues.length} ${issues.length === 1 ? 'issue' : 'issues'} on record`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#141416] px-3 py-2 text-sm text-zinc-300 hover:border-zinc-600 hover:text-zinc-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Feed
            </Link>
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#141416] px-3 py-2 text-sm text-zinc-300 hover:border-red-500/50 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" />
              Lock
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
        <section className="rounded-2xl border border-zinc-800 bg-[#141416] p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 border border-zinc-800">
              <FileText className="h-5 w-5 text-zinc-300" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Import WhatsApp export</h2>
              <p className="text-sm text-zinc-500">
                Upload a chat export or paste it below. Every parsed report is previewed before you import.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label htmlFor="import-category" className="text-sm text-zinc-400">
                Default category
              </label>
              <select
                id="import-category"
                value={defaultCategory}
                onChange={(event) => setDefaultCategory(event.target.value as IssueCategory)}
                className={FIELD_CLASS}
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="import-status" className="text-sm text-zinc-400">
                Default status
              </label>
              <select
                id="import-status"
                value={defaultStatus}
                onChange={(event) => setDefaultStatus(event.target.value as IssueStatus)}
                className={FIELD_CLASS}
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABEL[status]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="import-lat" className="text-sm text-zinc-400">
                Fallback latitude
              </label>
              <input
                id="import-lat"
                type="text"
                inputMode="decimal"
                value={fallbackLat}
                onChange={(event) => setFallbackLat(event.target.value)}
                className={`${FIELD_CLASS} font-mono`}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="import-lng" className="text-sm text-zinc-400">
                Fallback longitude
              </label>
              <input
                id="import-lng"
                type="text"
                inputMode="decimal"
                value={fallbackLng}
                onChange={(event) => setFallbackLng(event.target.value)}
                className={`${FIELD_CLASS} font-mono`}
              />
            </div>
          </div>

          <div className="space-y-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 hover:border-zinc-500 focus-within:ring-2 focus-within:ring-zinc-500">
              <Upload className="h-4 w-4" />
              Upload WhatsApp .txt Export
              <input
                type="file"
                accept=".txt,text/plain"
                onChange={handleExportFile}
                className="sr-only"
              />
            </label>
            <textarea
              value={rawText}
              onChange={(event) => {
                setRawText(event.target.value)
                setImportBanner(null)
              }}
              rows={8}
              placeholder="Or paste the exported WhatsApp chat text here"
              className={`${FIELD_CLASS} font-mono resize-y`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-zinc-300">Preview</h3>
              <span className="text-sm text-zinc-500">
                {parsedReports.length} {parsedReports.length === 1 ? 'report' : 'reports'} found
              </span>
            </div>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-zinc-800 bg-[#0A0A0B]">
              {parsedReports.length === 0 ? (
                <p className="px-4 py-6 text-sm text-zinc-500">
                  {rawText.trim()
                    ? 'No reports could be parsed from this text. Check that it is a WhatsApp export.'
                    : 'Reports appear here as soon as you upload or paste an export.'}
                </p>
              ) : (
                <ul className="divide-y divide-zinc-800">
                  {parsedReports.map((report, index) => (
                    <li key={`${report.reportNumber}-${index}`} className="px-4 py-3 space-y-1">
                      <p className="text-sm font-medium text-zinc-100">{report.title}</p>
                      <p className="text-sm text-zinc-400">{report.landmark ?? 'No landmark'}</p>
                      <p className="font-mono text-xs text-zinc-500">
                        {report.latitude}, {report.longitude}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {importBanner && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-sm ${
                importBanner.kind === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-red-500/40 bg-red-500/10 text-red-300'
              }`}
            >
              {importBanner.kind === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{importBanner.text}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleImportAll}
            disabled={parsedReports.length === 0 || importing}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-5 py-2.5 text-sm font-medium text-zinc-900 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Import All Reports
          </button>
        </section>

        <section className="space-y-4">
          <h2 className="text-base font-semibold">All issues</h2>

          {issuesError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{issuesError}</span>
            </div>
          )}

          {issuesLoading && issues.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading issues…
            </div>
          )}

          {!issuesLoading && !issuesError && issues.length === 0 && (
            <p className="rounded-xl border border-zinc-800 bg-[#141416] px-4 py-8 text-center text-sm text-zinc-500">
              No issues yet. Import a WhatsApp export above to add the first reports.
            </p>
          )}

          <ul className="space-y-4">
            {issues.map((issue) => {
              const isUpdating = statusUpdatingId === issue.id
              const isUploading = photoUploadingId === issue.id
              const rowError = rowErrors[issue.id]

              return (
                <li key={issue.id} className="rounded-2xl border border-zinc-800 bg-[#141416] p-5">
                  <div className="flex flex-col gap-5 sm:flex-row">
                    <div className="flex shrink-0 flex-col items-start gap-3 sm:w-40">
                      {issue.photo_url ? (
                        <img
                          src={issue.photo_url}
                          alt={`${issue.category} issue`}
                          className="h-28 w-40 rounded-lg border border-zinc-800 object-cover"
                        />
                      ) : (
                        <div className="flex h-28 w-40 items-center justify-center rounded-lg border border-dashed border-zinc-800 bg-[#0A0A0B] text-xs text-zinc-600">
                          No photo
                        </div>
                      )}
                      <label
                        className={`inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 focus-within:ring-2 focus-within:ring-zinc-500 ${
                          isUploading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:border-zinc-500'
                        }`}
                      >
                        {isUploading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ImagePlus className="h-4 w-4" />
                        )}
                        Attach Photo
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploading}
                          onChange={(event) => handleAttachPhoto(issue, event)}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${CATEGORY_STYLES[issue.category]}`}
                        >
                          {issue.category}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 text-sm ${STATUS_TEXT[issue.status]}`}>
                          <span className={`h-2 w-2 rounded-full ${STATUS_DOT[issue.status]}`} />
                          {STATUS_LABEL[issue.status]}
                        </span>
                        <span className="text-xs text-zinc-600">
                          {new Date(issue.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-zinc-200">
                        {issue.landmark ?? 'No landmark recorded'}
                      </p>
                      <p className="text-sm leading-relaxed text-zinc-400">{issue.description}</p>

                      <a
                        href={`https://www.google.com/maps?q=${issue.latitude},${issue.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-mono text-xs text-sky-400 hover:text-sky-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {issue.latitude}, {issue.longitude}
                      </a>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {STATUSES.map((status) => {
                          const active = issue.status === status
                          return (
                            <button
                              key={status}
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleStatusChange(issue, status)}
                              aria-pressed={active}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                active
                                  ? STATUS_ACTIVE[status]
                                  : 'border-zinc-800 bg-[#0A0A0B] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                              }`}
                            >
                              {isUpdating && !active && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              {status}
                            </button>
                          )
                        })}
                      </div>

                      {rowError && (
                        <p className="flex items-start gap-2 text-sm text-red-400" role="alert">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{rowError}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </main>
  )
}