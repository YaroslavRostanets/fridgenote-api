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

/** pending — чекає синку; delivered — на магніті, не прочитано; read — прогорнуто кнопкою магніта */
export type NoteStatus = 'pending' | 'delivered' | 'read'

export interface NoteMeta {
  id: string
  createdAt: string
  /** Магніт уже завантажив записку */
  isViewed: boolean
  status: NoteStatus
  deliveredAt: string | null
  readAt: string | null
}

export interface NoteAuthor {
  id: string
  name: string
  email: string
}

export interface NoteHistoryItem extends NoteMeta, NoteBitmaps {
  /** null — стара нотатка без автора або акаунт видалено */
  author: NoteAuthor | null
}

/** GET /api/devices/:id/notes?page=&limit= */
export interface NotesPage {
  items: NoteHistoryItem[]
  total: number
  page: number
  limit: number
  totalPages: number
  hasMore: boolean
  /** Останній синк магніта: чи встиг він забрати записку */
  deviceLastSeenAt: string | null
}

export interface FridgeApi {
  loginWithGoogle(idToken: string): Promise<AuthResponse>
  me(): Promise<User>
  listDevices(): Promise<Device[]>
  getDevice(id: string): Promise<Device>
  /** name / місто — необов'язково; без міста лишається поточне (для нового магніта — Київ) */
  pairDevice(pairingCode: string, settings?: DeviceSettings): Promise<Device>
  updateDevice(id: string, settings: DeviceSettings): Promise<Device>
  searchCities(query: string): Promise<CityOption[]>
  /** Відв'язує магніт лише від свого акаунту */
  removeDevice(id: string): Promise<void>
  sendNote(deviceId: string, bitmaps: NoteBitmaps): Promise<NoteMeta>
  listNotes(deviceId: string, page?: number, limit?: number): Promise<NotesPage>
}
