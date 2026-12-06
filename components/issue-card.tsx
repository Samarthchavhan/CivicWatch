import { MapPin, Clock, ExternalLink } from 'lucide-react'
import type { CivicIssue, IssueStatus } from '@/lib/supabase'

interface IssueCardProps {
  issue: CivicIssue
}

const STATUS_STYLES: Record<IssueStatus, string> = {
  OPEN: 'border-red-200 bg-red-50 text-red-700',
  IN_PROGRESS: 'border-blue-200 bg-blue-50 text-blue-700',
  RESOLVED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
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

  return (
    <article className="w-full overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <img
        src={issue.photo_url}
        alt={`${issue.category} issue`}
        className="aspect-video w-full object-cover"
        loading="lazy"
      />

      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
            {issue.category}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_STYLES[issue.status]}`}
          >
            {STATUS_LABELS[issue.status]}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-gray-800">{issue.description}</p>

        <div className="space-y-1.5 text-xs text-gray-500">
          {issue.landmark && (
            <p className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{issue.landmark}</span>
            </p>
          )}
          <p className="flex items-center gap-1.5">
            <Clock className="h-4 w-4 shrink-0" />
            <time dateTime={issue.created_at}>{formatDateTime(issue.created_at)}</time>
          </p>
        </div>
      </div>

      <div className="border-t border-gray-100 p-4">
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 transition hover:border-blue-400 hover:bg-blue-50"
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          <span>
            View Exact GPS Pin ({issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)})
          </span>
        </a>
      </div>
    </article>
  )
}