import { supabase } from '@/lib/supabase'
import type { CivicIssue, IssueCategory, IssueStatus } from '@/lib/supabase'

export async function uploadIssuePhoto(file: File): Promise<string> {
  const path = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, '')}`

  const { error } = await supabase.storage.from('issue-photos').upload(path, file)

  if (error) {
    throw new Error(`Failed to upload photo: ${error.message}`)
  }

  const { data } = supabase.storage.from('issue-photos').getPublicUrl(path)

  return data.publicUrl
}

export async function createCivicIssue(payload: {
  category: IssueCategory
  description: string
  latitude: number
  longitude: number
  landmark?: string
  photo_url: string
}): Promise<CivicIssue> {
  const { data, error } = await supabase
    .from('civic_issues')
    .insert({
      category: payload.category,
      description: payload.description,
      latitude: payload.latitude,
      longitude: payload.longitude,
      landmark: payload.landmark?.trim() || null,
      photo_url: payload.photo_url,
      status: 'OPEN',
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create issue: ${error.message}`)
  }

  return data as CivicIssue
}

export async function getCivicIssues(): Promise<CivicIssue[]> {
  const { data, error } = await supabase
    .from('civic_issues')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Failed to fetch issues: ${error.message}`)
  }

  return (data ?? []) as CivicIssue[]
}

export async function updateCivicIssueStatus(id: string, status: IssueStatus): Promise<void> {
  const { error } = await supabase.from('civic_issues').update({ status }).eq('id', id)

  if (error) {
    throw new Error(`Failed to update issue status: ${error.message}`)
  }
}