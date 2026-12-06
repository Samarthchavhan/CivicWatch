import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export type IssueCategory = 'Garbage' | 'Pothole' | 'Waterlogging' | 'Streetlight' | 'Other'

export type IssueStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'

export interface CivicIssue {
  id: string
  created_at: string
  category: IssueCategory
  description: string
  latitude: number
  longitude: number
  landmark: string | null
  photo_url: string | null
  status: IssueStatus
}