'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Lock, CheckCircle2, Clock, AlertTriangle, ExternalLink, ArrowLeft, LogOut } from 'lucide-react'
import type { CivicIssue, IssueStatus } from '@/lib/supabase'
import { getCivicIssues, updateCivicIssueStatus } from '@/lib/db'

const ADMIN_PASSCODE = 'Sai@1234'
const AUTH_STORAGE_KEY = 'civicwatch_admin_auth'

const STATUSES: IssueStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED']

const STATUS_LABELS: Record<IssueStatus, string> = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN PROGRESS',
  RESOLVED: 'RESOLVED',
}

const STATUS_DOT_STYLES: Record<IssueStatus, string> = {
  OPEN: 'bg-red-600',
  IN_PROGRESS: 'bg-blue-600',
  RESOLVED: 'bg-emerald-600',
}

const STATUS_TEXT_STYLES: Record<IssueStatus, string> = {
  OPEN: 'text-red-700',
  IN_PROGRESS: 'text-blue-700',
  RESOLVED: 'text-emerald-700',
}

const STATUS_ICONS: Record<IssueStatus, React.ReactNode> = {
  OPEN: <AlertTriangle className="h-3.5 w-3.5 shrink-0" />,
  IN_PROGRESS: <Clock className="h-3.5 w-3.5 shrink-0" />,
  RESOLVED: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />,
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
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    try {
      setIsAuthenticated(window.localStorage.getItem(AUTH_STORAGE_KEY) === 'true')
    } catch {
      setIsAuthenticated(false)
    }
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

  const handleUnlock = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (passcode === ADMIN_PASSCODE) {
      try {
        window.localStorage.setItem(AUTH_STORAGE_KEY, 'true')
      } catch {
        setAuthError(null)
      }
      setAuthError(null)
      setPasscode('')
      setIsAuthenticated(true)
    } else {
      setAuthError('Incorrect passcode. Please try again.')
    }
  }

  const handleLock = () => {
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY)
    } catch {
      setAuthError(null)
    }
    setIsAuthenticated(false)
    setPasscode('')
    setAuthError(null)
    setIssues([])
    setLoadError(null)
    setActionError(null)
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

  if (!authChecked) {
    return <div className="min-h-screen bg-[#FAFAF8]" />
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] px-4 text-stone-900">
        <div className="w-full max-w-sm">
          <form
            onSubmit={handleUnlock}
            className="space-y-5 rounded-lg border border-stone-200 bg-white p-6"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-stone-900 text-white">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-serif text-xl font-bold leading-tight">Admin Access</h1>
                <p className="text-xs text-stone-500">Civic Watch — Municipal Admin Control</p>
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="admin-passcode"
                className="block font-mono text-[11px] uppercase tracking-[0.2em] text-stone-500"
              >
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
                className="w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 placeholder-stone-400 focus:border-stone-900 focus:outline-none"
                placeholder="Enter passcode"
              />
              {authError && (
                <p role="alert" className="text-sm text-red-700">
                  {authError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-stone-900 px-4 py-3 font-mono text-xs font-medium uppercase tracking-[0.2em] text-white transition hover:bg-stone-800"
            >
              Unlock
            </button>
          </form>

          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 text-sm text-stone-500 transition hover:text-stone-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Feed
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-stone-900">
      <header className="border-b border-stone-200">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
              Civic Watch — Municipal Admin Control
            </h1>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-stone-500">
              {issues.length} {issues.length === 1 ? 'report' : 'reports'} on record
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 border border-stone-300 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-stone-600 transition hover:border-stone-900 hover:text-stone-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Feed
            </Link>
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 border border-stone-900 bg-stone-900 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-white transition hover:bg-stone-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
        {actionError && (
          <div role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {actionError}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="border border-red-300 bg-white px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-red-800 transition hover:border-red-800"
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
                className="flex animate-pulse flex-col overflow-hidden rounded-lg border border-stone-200 bg-white sm:flex-row"
              >
                <div className="aspect-video w-full bg-stone-200 sm:w-56" />
                <div className="flex-1 space-y-3 p-4">
                  <div className="h-3 w-1/4 rounded bg-stone-200" />
                  <div className="h-3 w-full rounded bg-stone-200" />
                  <div className="h-3 w-2/3 rounded bg-stone-200" />
                </div>
              </div>
            ))}
          </div>
        ) : issues.length === 0 && !loadError ? (
          <div className="border border-dashed border-stone-300 px-4 py-16 text-center">
            <p className="font-serif text-lg font-semibold text-stone-800">No reports on record</p>
            <p className="mt-1 text-sm text-stone-500">New citizen reports will appear here.</p>
          </div>
        ) : (
          issues.map((issue) => {
            const mapsUrl = `https://www.google.com/maps?q=${issue.latitude},${issue.longitude}`
            const isUpdating = updatingId === issue.id

            return (
              <article
                key={issue.id}
                className="flex flex-col overflow-hidden rounded-lg border border-stone-200 bg-white sm:flex-row"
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
                    <span className="rounded bg-stone-900/85 px-2.5 py-1 text-xs font-medium text-white">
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

                  {issue.landmark && (
                    <p className="text-sm font-semibold text-stone-900">{issue.landmark}</p>
                  )}

                  <p className="text-sm leading-relaxed text-stone-800">{issue.description}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <time dateTime={issue.created_at}>{formatDateTime(issue.created_at)}</time>
                    </span>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 border-b border-stone-900 pb-0.5 font-medium text-stone-900 transition hover:border-stone-400 hover:text-stone-600"
                    >
                      <span className="font-mono tabular-nums">
                        {issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-stone-200 pt-3">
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
                          className={`inline-flex items-center justify-center gap-1.5 border px-2 py-2 font-mono text-[10px] uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-60 sm:text-[11px] ${
                            active
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-300 bg-white text-stone-600 hover:border-stone-900 hover:text-stone-900'
                          }`}
                        >
                          {STATUS_ICONS[status]}
                          {STATUS_LABELS[status]}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </article>
            )
          })
        )}
      </main>
    </div>
  )
}