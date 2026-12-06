'use client'

import React, { useState } from 'react'
import { Camera, MapPin, Send, CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react'
import type { IssueCategory } from '@/lib/supabase'
import { uploadIssuePhoto, createCivicIssue } from '@/lib/db'

interface ReportFormProps {
  onIssueCreated?: () => void
}

const CATEGORIES: IssueCategory[] = ['Garbage', 'Pothole', 'Waterlogging', 'Streetlight', 'Other']

export default function ReportForm({ onIssueCreated }: ReportFormProps) {
  const [category, setCategory] = useState<IssueCategory>('Garbage')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [inputKey, setInputKey] = useState<number>(0)
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [locating, setLocating] = useState<boolean>(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [landmark, setLandmark] = useState<string>('')
  const [description, setDescription] = useState<string>('')
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [success, setSuccess] = useState<boolean>(false)

  const clearPhoto = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
    setFile(null)
    setPreviewUrl(null)
    setInputKey((key) => key + 1)
  }

  const handlePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files && event.target.files[0] ? event.target.files[0] : null

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }

    if (!selected) {
      setFile(null)
      setPreviewUrl(null)
      return
    }

    setFile(selected)
    setPreviewUrl(URL.createObjectURL(selected))
    setFormError(null)
    setSuccess(false)
  }

  const handleCaptureLocation = () => {
    setLocationError(null)
    setSuccess(false)

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Geolocation is not supported by this browser.')
      return
    }

    setLocating(true)

    navigator.geolocation.getCurrentPosition(
      (position: GeolocationPosition) => {
        setLatitude(position.coords.latitude)
        setLongitude(position.coords.longitude)
        setLocating(false)
        setFormError(null)
      },
      (error: GeolocationPositionError) => {
        setLocating(false)
        if (error.code === error.PERMISSION_DENIED) {
          setLocationError('Location permission was denied. Please allow location access and try again.')
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setLocationError('Your location is currently unavailable. Please try again.')
        } else if (error.code === error.TIMEOUT) {
          setLocationError('Locating timed out. Please try again.')
        } else {
          setLocationError('Unable to capture your location. Please try again.')
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const resetForm = () => {
    setCategory('Garbage')
    clearPhoto()
    setLatitude(null)
    setLongitude(null)
    setLocationError(null)
    setLandmark('')
    setDescription('')
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSuccess(false)
    setFormError(null)

    if (!file) {
      setFormError('Please add a photo of the issue.')
      return
    }

    if (latitude === null || longitude === null) {
      setFormError('Please capture your GPS location.')
      return
    }

    if (description.trim().length === 0) {
      setFormError('Please describe the issue.')
      return
    }

    setSubmitting(true)

    try {
      const photoUrl = await uploadIssuePhoto(file)

      await createCivicIssue({
        category,
        description: description.trim(),
        latitude,
        longitude,
        landmark,
        photo_url: photoUrl,
      })

      resetForm()
      setSuccess(true)
      onIssueCreated?.()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-xl space-y-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6"
    >
      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <p>Thank you! Your issue has been reported successfully.</p>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{formError}</p>
        </div>
      )}

      <div className="space-y-2">
        <span className="block text-sm font-semibold text-gray-900">Category</span>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((item) => {
            const active = item === category
            return (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                aria-pressed={active}
                disabled={submitting}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-gray-300 bg-white text-gray-700 hover:border-blue-400 hover:bg-blue-50'
                }`}
              >
                {item}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-sm font-semibold text-gray-900">Photo</span>
        {previewUrl ? (
          <div className="relative overflow-hidden rounded-xl border border-gray-200">
            <img src={previewUrl} alt="Issue preview" className="h-56 w-full object-cover" />
            <button
              type="button"
              onClick={clearPhoto}
              disabled={submitting}
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-black/85 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <X className="h-4 w-4" />
              Remove
            </button>
          </div>
        ) : (
          <label className="flex h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 text-gray-600 transition hover:border-blue-400 hover:bg-blue-50">
            <Camera className="h-8 w-8" />
            <span className="text-sm font-medium">Tap to take or upload a photo</span>
            <input
              key={inputKey}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoChange}
              disabled={submitting}
              className="hidden"
            />
          </label>
        )}
      </div>

      <div className="space-y-2">
        <span className="block text-sm font-semibold text-gray-900">Location</span>
        <button
          type="button"
          onClick={handleCaptureLocation}
          disabled={locating || submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm font-medium text-gray-800 transition hover:border-blue-400 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <MapPin className="h-5 w-5" />}
          {locating ? 'Locating...' : 'Capture GPS Location'}
        </button>

        {latitude !== null && longitude !== null && (
          <div className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-1.5 text-sm font-medium text-green-800">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {latitude.toFixed(6)}, {longitude.toFixed(6)}
            </span>
          </div>
        )}

        {locationError && (
          <p role="alert" className="flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{locationError}</span>
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor="landmark" className="block text-sm font-semibold text-gray-900">
          Landmark <span className="font-normal text-gray-500">(optional)</span>
        </label>
        <input
          id="landmark"
          type="text"
          value={landmark}
          onChange={(event) => setLandmark(event.target.value)}
          placeholder="e.g. Near Nandivali Talav, Kalyan East"
          disabled={submitting}
          className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="description" className="block text-sm font-semibold text-gray-900">
          Description
        </label>
        <textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Describe the issue clearly..."
          rows={4}
          required
          disabled={submitting}
          className="w-full resize-none rounded-xl border border-gray-300 px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
        {submitting ? 'Submitting...' : 'Submit Report'}
      </button>
    </form>
  )
} 