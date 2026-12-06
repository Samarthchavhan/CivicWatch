import type { IssueCategory, IssueStatus } from '@/lib/supabase'

export interface ParsedCivicReport {
  reportNumber: number
  title: string
  category: IssueCategory
  description: string
  latitude: number
  longitude: number
  landmark: string | null
  status: IssueStatus
}

const INVISIBLE_MARKS = /[\u200B-\u200F\u202A-\u202E]/g
const NON_BREAKING_SPACE = /\u00A0/g

const REPORT_HEADER_SPLIT = /(?=Civic Issue Report\s*#\s*\d+)/i
const REPORT_NUMBER_PATTERN = /Civic Issue Report\s*#\s*(\d+)/i

const CHAT_TRAILER_PATTERN =
  /\n[^\S\n]*\[?\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[APap]\.?[Mm]\.?)?\]?\s*(?:-\s*)?[^\n:]{0,60}:?\s*$/

const ISSUE_PATTERN =
  /\bIssue\s*:\s*([\s\S]*?)(?=\s*•|\s*(?:Location|Coordinates)\s*:|\s*KDMC\s*Ref(?:erence)?\s*:|\s*Assigned\s*Dept(?:artment)?\s*:|$)/i
const LOCATION_PATTERN = /\bLocation\s*:\s*([^\n•]*)/i
const KDMC_PATTERN = /\bKDMC\s*Ref(?:erence)?\s*:\s*([^\n•]*)/i
const DEPARTMENT_PATTERN = /\bAssigned\s*Dept(?:artment)?\s*:\s*([^\n•]*)/i

const COORDINATE_PATTERN = /(-?\d{1,2}\.\d{4,})[\s°NSns,]+(-?\d{1,3}\.\d{4,})/

const LANDMARK_COORDINATE_NOTE_PATTERN =
  /\s*\([^)]*(?:\bcoordinates?\b|\bcoords?\b|\bgps\b|\d{1,2}\.\d{4,})[^)]*\)?\s*$/i
const LANDMARK_COORDINATE_PAIR_PATTERN =
  /\(?\s*-?\d{1,2}\.\d{4,}[\s°NSns,]+-?\d{1,3}\.\d{4,}\s*°?\s*[EWew]?\s*\)?/g
const LANDMARK_TRAILING_LABEL_PATTERN = /\s*(?:\bnear\s+)?\b(?:coordinates?|coords?|gps)\b\s*:?\s*$/i

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function matchGroup(text: string, pattern: RegExp): string {
  const match = text.match(pattern)

  return match && match[1] ? collapseWhitespace(match[1]) : ''
}

function cleanLandmark(value: string): string | null {
  const cleaned = collapseWhitespace(
    value
      .replace(LANDMARK_COORDINATE_NOTE_PATTERN, '')
      .replace(LANDMARK_COORDINATE_PAIR_PATTERN, '')
      .replace(LANDMARK_TRAILING_LABEL_PATTERN, '')
  )
    .replace(/[\s,|\-–:(]+$/g, '')
    .trim()

  return cleaned.length > 0 ? cleaned : null
}

function detectCategory(issueText: string, fallback: IssueCategory): IssueCategory {
  const lower = issueText.toLowerCase()

  if (lower.includes('pothole')) {
    return 'Pothole'
  }

  if (lower.includes('waterlog') || lower.includes('drain')) {
    return 'Waterlogging'
  }

  if (/street\s?light|\blights?\b/.test(lower)) {
    return 'Streetlight'
  }

  return fallback
}

function extractCoordinates(
  chunk: string,
  fallbackLat: number,
  fallbackLng: number
): { latitude: number; longitude: number } {
  const match = chunk.match(COORDINATE_PATTERN)

  if (!match) {
    return { latitude: fallbackLat, longitude: fallbackLng }
  }

  const latitude = Number.parseFloat(match[1])
  const longitude = Number.parseFloat(match[2])

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return { latitude: fallbackLat, longitude: fallbackLng }
  }

  return { latitude, longitude }
}

export function parseWhatsAppExport(
  rawText: string,
  defaultCategory: IssueCategory = 'Garbage',
  defaultStatus: IssueStatus = 'RESOLVED',
  fallbackLat = 19.2215,
  fallbackLng = 73.1368
): ParsedCivicReport[] {
  const text = rawText
    .replace(INVISIBLE_MARKS, '')
    .replace(NON_BREAKING_SPACE, ' ')
    .replace(/\r\n?/g, '\n')

  const reports: ParsedCivicReport[] = []

  text.split(REPORT_HEADER_SPLIT).forEach((rawChunk) => {
    const chunk = rawChunk.replace(CHAT_TRAILER_PATTERN, '')

    const numberMatch = chunk.match(REPORT_NUMBER_PATTERN)
    const reportNumber = numberMatch ? Number.parseInt(numberMatch[1], 10) : 0

    const issueText = matchGroup(chunk, ISSUE_PATTERN)

    if (issueText.length < 5) {
      return
    }

    const locationText = matchGroup(chunk, LOCATION_PATTERN)
    const landmark = locationText.length > 0 ? cleanLandmark(locationText) : null
    const kdmcRef = matchGroup(chunk, KDMC_PATTERN)
    const dept = matchGroup(chunk, DEPARTMENT_PATTERN)
    const { latitude, longitude } = extractCoordinates(chunk, fallbackLat, fallbackLng)

    reports.push({
      reportNumber,
      title: reportNumber > 0 ? `Civic Issue Report #${reportNumber}` : 'Civic Issue Report',
      category: detectCategory(issueText, defaultCategory),
      description: `[Report #${reportNumber}${kdmcRef ? ` | KDMC: ${kdmcRef}` : ''}${dept ? ` | ${dept}` : ''}] ${issueText}`,
      latitude,
      longitude,
      landmark,
      status: defaultStatus,
    })
  })

  return reports.sort((a, b) => a.reportNumber - b.reportNumber)
}