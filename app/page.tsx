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
    { label: 'TOTAL', value: totalCount, valueClass: 'text-stone-900' },
    { label: 'OPEN', value: openCount, valueClass: 'text-red-700' },
    { label: 'RESOLVED', value: resolvedCount, valueClass: 'text-emerald-700' },
  ]

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-stone-900">
      <header className="border-b border-stone-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between border-b border-stone-200 py-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
              </span>
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-stone-600">
                Live Ward Feed
              </span>
            </div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-stone-500 transition hover:text-stone-900"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Admin
            </Link>
          </div>

          <div className="flex flex-col gap-6 py-6 sm:py-8 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="font-serif text-4xl font-bold tracking-tight text-stone-900 sm:text-5xl">
                Civic Watch
              </h1>
              <p className="mt-2 text-sm text-stone-500">Geo-tagged neighborhood infrastructure log</p>
            </div>

            <dl className="flex items-stretch divide-x divide-stone-200 border-y border-stone-200">
              {stats.map((stat) => (
                <div key={stat.label} className="flex flex-col gap-1 px-4 py-2 first:pl-0 last:pr-0 sm:px-6">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-stone-500">
                    {stat.label}
                  </dt>
                  <dd className={`font-mono text-2xl font-semibold tabular-nums ${stat.valueClass}`}>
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
          className="mb-6 flex w-full items-center justify-center gap-2 border border-stone-900 bg-stone-900 px-4 py-3 font-mono text-xs font-medium uppercase tracking-[0.2em] text-white transition hover:bg-stone-800 lg:hidden"
        >
          <PlusCircle className="h-4 w-4" />
          {showForm ? 'Hide Form' : 'Report Issue'}
        </button>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
          <aside
            className={`${showForm ? 'block' : 'hidden'} lg:sticky lg:top-6 lg:col-span-5 lg:block lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto`}
          >
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.2em] text-stone-500">
              File a report
            </p>
            <ReportForm onIssueCreated={handleIssueCreated} />
          </aside>

          <section aria-label="Reported issues" className="min-w-0 space-y-5 lg:col-span-7">
            <div className="flex items-center gap-3 border-b border-stone-200 pb-4">
              <Filter className="h-4 w-4 shrink-0 text-stone-400" />
              <div className="flex gap-2 overflow-x-auto">
                {FILTERS.map((filter) => {
                  const active = filter === selectedFilter
                  return (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setSelectedFilter(filter)}
                      aria-pressed={active}
                      className={`shrink-0 rounded-full border px-3.5 py-1 text-sm font-medium transition ${
                        active
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-300 bg-transparent text-stone-600 hover:border-stone-900 hover:text-stone-900'
                      }`}
                    >
                      {filter}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-stone-500">
                Feed <span className="text-stone-900">({filteredIssues.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  void loadIssues(true)
                }}
                disabled={refreshing}
                className="inline-flex items-center gap-2 border border-stone-300 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-stone-600 transition hover:border-stone-900 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {loadError && (
              <div role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {loadError}
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="animate-pulse overflow-hidden rounded-xl border border-stone-200 bg-white">
                    <div className="aspect-video w-full bg-stone-200" />
                    <div className="space-y-3 p-4">
                      <div className="h-3 w-1/3 rounded bg-stone-200" />
                      <div className="h-3 w-full rounded bg-stone-200" />
                      <div className="h-3 w-2/3 rounded bg-stone-200" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-stone-300 px-4 py-16 text-center">
                <MapPin className="h-7 w-7 text-stone-400" />
                <p className="font-serif text-lg font-semibold text-stone-800">No issues on record</p>
                <p className="text-sm text-stone-500">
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