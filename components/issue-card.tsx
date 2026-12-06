import { MapPin, Clock, ExternalLink } from 'lucide-react'
import type { CivicIssue, IssueStatus } from '@/lib/supabase'

interface IssueCardProps {
  issue: CivicIssue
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

const STATUS_LABELS: Record<IssueStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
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

export default function IssueCard({ issue }: IssueCardProps) {
  const mapsUrl = `https://www.google.com/maps?q=${issue.latitude},${issue.longitude}`
  const coordinates = `${issue.latitude.toFixed(5)}, ${issue.longitude.toFixed(5)}`

  return (
    <article className="w-full overflow-hidden rounded-lg border border-stone-200 bg-white">
      <div className="relative">
        <img
          src={issue.photo_url}
          alt={`${issue.category} issue`}
          className="aspect-video w-full object-cover"
          loading="lazy"
        />
        <span className="absolute left-2 top-2 rounded bg-stone-900/85 px-2.5 py-1 text-xs font-medium text-white">
          {issue.category}
        </span>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_STYLES[issue.status]}`} />
          <span
            className={`font-mono text-[11px] font-semibold uppercase tracking-[0.15em] ${STATUS_TEXT_STYLES[issue.status]}`}
          >
            {STATUS_LABELS[issue.status]}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-stone-800">{issue.description}</p>

        <div className="space-y-1.5 text-xs text-stone-500">
          {issue.landmark && (
            <p className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{issue.landmark}</span>
            </p>
          )}
          <p className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <time dateTime={issue.created_at}>{formatDateTime(issue.created_at)}</time>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 px-4 py-3">
        <span className="font-mono text-xs tabular-nums text-stone-600">{coordinates}</span>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 border-b border-stone-900 pb-0.5 text-xs font-medium text-stone-900 transition hover:border-stone-400 hover:text-stone-600"
        >
          Open in Google Maps
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </a>
      </div>
    </article>
  )
}