'use client'

import React, { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { ShieldAlert, PlusCircle, Filter, RefreshCw, MapPin } from 'lucide-react'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { CivicIssue, IssueCategory } from '@/lib/supabase'
import { getCivicIssues } from '@/lib/db'
import ReportForm from '@/components/report-form'
import IssueCard from '@/components/issue-card'

type CategoryFilter = 'All' | IssueCategory

const FILTERS: CategoryFilter[] = ['All', 'Garbage', 'Pothole', 'Waterlogging', 'Streetlight', 'Other']

export default function HomePage() {
  const [issues, setIssues] = useState<CivicIssue[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [refreshing, setRefreshing] = useState<boolean>(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedFilter, setSelectedFilter] = useState<CategoryFilter>('All')
  const [showForm, setShowForm] = useState<boolean>(false)

  const loadIssues = useCallback(async (isManual: boolean) => {
    if (isManual) {
      setRefreshing(true)
    }

    try {
      const data = await getCivicIssues()
      setIssues(data)
      setLoadError(null)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Failed to load issues.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadIssues(false)
  }, [loadIssues])

  useEffect(() => {
    const channel = supabase
      .channel('civic-issues-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'civic_issues' },
        (payload: RealtimePostgresChangesPayload<CivicIssue>) => {
          if (payload.eventType === 'INSERT') {
            const created = payload.new
            setIssues((previous) =>
              previous.some((item) => item.id === created.id) ? previous : [created, ...previous]
            )
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new
            setIssues((previous) => previous.map((item) => (item.id === updated.id ? updated : item)))
          } else if (payload.eventType === 'DELETE') {
            const removedId = payload.old.id
            if (removedId) {
              setIssues((previous) => previous.filter((item) => item.id !== removedId))
            }
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  const handleIssueCreated = () => {
    setShowForm(false)
    void loadIssues(false)
  }

  const totalCount = issues.length
  const openCount = issues.filter((item) => item.status === 'OPEN').length
  const resolvedCount = issues.filter((item) => item.status === 'RESOLVED').length

  const filteredIssues =
    selectedFilter === 'All' ? issues : issues.filter((item) => item.category === selectedFilter)

  const stats: { label: string; value: number; valueClass: string }[] = [
    { label: 'TOTAL', value: totalCount, valueClass: 'text-zinc-100' },
    { label: 'OPEN', value: openCount, valueClass: 'text-red-400' },
    { label: 'RESOLVED', value: resolvedCount, valueClass: 'text-emerald-400' },
  ]

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100">
      <header className="border-b border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between border-b border-zinc-800/80 py-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-emerald-400">
                Live Ward Feed
              </span>
            </div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500 transition hover:text-zinc-100"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Admin
            </Link>
          </div>

          <div className="flex flex-col gap-6 py-6 sm:py-8 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-4xl font-bold tracking-tight text-zinc-50 sm:text-5xl">Civic Watch</h1>
              <p className="mt-2 text-sm text-zinc-400">
                Geo-tagged neighborhood infrastructure log — Kalyan
              </p>
            </div>

            <dl className="flex flex-wrap items-center gap-2">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="inline-flex items-center gap-2.5 rounded-full border border-zinc-800 bg-[#141416] px-4 py-2"
                >
                  <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                    {stat.label}
                  </dt>
                  <dd className={`font-mono text-base font-semibold tabular-nums ${stat.valueClass}`}>
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <button
          type="button"
          onClick={() => setShowForm((previous) => !previous)}
          aria-expanded={showForm}
          className="mb-6 flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-3 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-zinc-950 transition hover:bg-white lg:hidden"
        >
          <PlusCircle className="h-4 w-4" />
          {showForm ? 'Hide Form' : 'Report Issue'}
        </button>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
          <aside
            className={`${showForm ? 'block' : 'hidden'} lg:sticky lg:top-6 lg:col-span-5 lg:block lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto`}
          >
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
              File a report
            </p>
            <ReportForm onIssueCreated={handleIssueCreated} />
          </aside>

          <section aria-label="Reported issues" className="min-w-0 space-y-5 lg:col-span-7">
            <div className="flex items-center gap-3 border-b border-zinc-800/80 pb-4">
              <Filter className="h-4 w-4 shrink-0 text-zinc-600" />
              <div className="flex gap-2 overflow-x-auto">
                {FILTERS.map((filter) => {
                  const active = filter === selectedFilter
                  return (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setSelectedFilter(filter)}
                      aria-pressed={active}
                      className={`shrink-0 rounded-full px-3.5 py-1 text-sm transition ${
                        active
                          ? 'bg-zinc-100 font-medium text-zinc-950'
                          : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100'
                      }`}
                    >
                      {filter}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
                Feed <span className="text-zinc-100">({filteredIssues.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  void loadIssues(true)
                }}
                disabled={refreshing}
                className="inline-flex items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {loadError && (
              <div
                role="alert"
                className="rounded-lg border border-red-900/60 bg-red-950/40 p-4 text-sm text-red-300"
              >
                {loadError}
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
                {[0, 1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="animate-pulse overflow-hidden rounded-lg border border-zinc-800 bg-[#141416]"
                  >
                    <div className="aspect-video w-full bg-zinc-800" />
                    <div className="space-y-3 p-4">
                      <div className="h-3 w-1/3 rounded bg-zinc-800" />
                      <div className="h-3 w-full rounded bg-zinc-800" />
                      <div className="h-3 w-2/3 rounded bg-zinc-800" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-800 bg-[#141416] px-4 py-16 text-center">
                <MapPin className="h-7 w-7 text-zinc-600" />
                <p className="text-lg font-semibold text-zinc-200">No issues on record</p>
                <p className="text-sm text-zinc-500">
                  {selectedFilter === 'All'
                    ? 'Be the first to report a civic issue in your area.'
                    : `No ${selectedFilter} issues have been reported yet.`}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
                {filteredIssues.map((issue) => (
                  <IssueCard key={issue.id} issue={issue} />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}