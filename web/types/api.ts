/** Відповіді fridgenote-api (див. ../CLAUDE.md → API contract). */

export interface User {
  id: string
  email: string
  name: string
  avatarUrl: string | null
  createdAt: string
}

export interface AuthResponse {
  accessToken: string
  user: User
}

export interface Device {
  id: string
  hardwareId: string
  name: string
  pairingCode: string
  batteryLevel: number | null
  /** °C */
  temperature: number | null
  /** % */
  humidity: number | null
  /** hPa */
  pressure: number | null
  /** Місто погоди на магніті */
  city: string
  latitude: number
  longitude: number
  /** IANA, напр. Europe/Kyiv */
  timezone: string
  lastSeenAt: string | null
  isOnline: boolean
}

/** Місто погоди: лише цілим (назва + координати + часовий пояс). */
export interface DeviceLocation {
  city: string
  latitude: number
  longitude: number
  timezone: string
}

export interface DeviceSettings extends Partial<DeviceLocation> {
  name?: string
}

/** Результат GET /api/weather/cities (Open-Meteo Geocoding). */
export interface CityOption {
  name: string
  admin1: string | null
  country: string | null
  countryCode: string | null
  latitude: number
  longitude: number
  timezone: string
}

export const DEFAULT_LOCATION: DeviceLocation = {
  city: 'Київ',
  latitude: 50.4501,
  longitude: 30.5234,
  timezone: 'Europe/Kyiv'
}

export interface NoteBitmaps {
  black_b64: string
  red_b64: string
}

export interface NoteMeta {
  id: string
  createdAt: string
  isViewed: boolean
}

export type NoteHistoryItem = NoteMeta & NoteBitmaps

export type AuthMode = 'api' | 'demo'

/** Однаковий інтерфейс для справжнього API і демо-режиму. */
export interface FridgeApi {
  loginWithGoogle(idToken: string): Promise<AuthResponse>
  me(): Promise<User>
  listDevices(): Promise<Device[]>
  getDevice(id: string): Promise<Device>
  /** name / місто — необов'язково; без міста лишається поточне (для нового магніта — Київ) */
  pairDevice(pairingCode: string, settings?: DeviceSettings): Promise<Device>
  updateDevice(id: string, settings: DeviceSettings): Promise<Device>
  searchCities(query: string): Promise<CityOption[]>
  removeDevice(id: string): Promise<void>
  sendNote(deviceId: string, bitmaps: NoteBitmaps): Promise<NoteMeta>
  listNotes(deviceId: string, limit?: number): Promise<NoteHistoryItem[]>
}
