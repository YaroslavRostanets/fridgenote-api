// Демо-режим: той самий інтерфейс, що й справжній API, але всі дані — у localStorage.
// Дозволяє пройти весь застосунок (список, прив'язка, редактор, історія) без бекенду і БД.
import { DEFAULT_LOCATION } from '~/types/api'
import type { AuthResponse, CityOption, Device, DeviceLocation, DeviceSettings, FridgeApi, NoteBitmaps, NoteHistoryItem, NoteMeta, User } from '~/types/api'
import { ApiError } from './apiError'
import { EINK_HEIGHT, EINK_WIDTH } from './einkDither'
import { canvasToBitmaps } from './einkExporter'
import { isValidPairingCode, normalizePairingCode, randomPairingCode } from './pairingCode'

const STORAGE_KEY = 'warmink.demo.v1'
const SYNC_PERIOD_MS = 15 * 60 * 1000 // магніт прокидається кожні 15 хв
const ONLINE_THRESHOLD_MS = 65 * 60 * 1000
const MAX_NOTES_PER_DEVICE = 10
const LATENCY_MS = 250

interface DemoDevice {
  id: string
  hardwareId: string
  name: string
  pairingCode: string
  batteryLevel: number
  /** Базові значення телеметрії, до яких додаються невеликі коливання */
  base: { temperature: number; humidity: number; pressure: number }
  /** online: lastSeenAt рухається разом із часом (синк кожні 15 хв); offline: фіксований */
  simulateOnline: boolean
  createdAt: number
  frozenLastSeenAt: number
  /** Немає у збережених до появи міст даних -> Київ */
  location?: DeviceLocation
}

interface DemoState {
  version: 1
  user: User
  devices: DemoDevice[]
  notes: Record<string, NoteHistoryItem[]>
}

const DEMO_USER: User = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'demo@warmink.local',
  name: 'Демо Користувач',
  avatarUrl: null,
  createdAt: new Date('2026-11-01T10:00:00Z').toISOString()
}

/** Кілька міст для пошуку в демо (справжній пошук — Open-Meteo через бекенд). */
const DEMO_CITIES: CityOption[] = [
  ['Київ', 'Київ', 50.4501, 30.5234],
  ['Львів', 'Львівська область', 49.8383, 24.0232],
  ['Одеса', 'Одеська область', 46.4825, 30.7233],
  ['Харків', 'Харківська область', 49.9935, 36.2304],
  ['Дніпро', 'Дніпропетровська область', 48.4647, 35.0462],
  ['Вінниця', 'Вінницька область', 49.2331, 28.4682],
  ['Івано-Франківськ', 'Івано-Франківська область', 48.9226, 24.7111],
  ['Ужгород', 'Закарпатська область', 48.6208, 22.2879]
].map(([name, admin1, latitude, longitude]) => ({
  name: name as string,
  admin1: admin1 as string,
  country: 'Україна',
  countryCode: 'UA',
  latitude: latitude as number,
  longitude: longitude as number,
  timezone: 'Europe/Kyiv'
}))

/** Місто приймається лише цілим, як у бекенді. */
function applySettings(device: DemoDevice, settings: DeviceSettings) {
  if (settings.name?.trim()) device.name = settings.name.trim()
  const { city, latitude, longitude, timezone } = settings
  if ([city, latitude, longitude, timezone].some(v => v !== undefined)) {
    if (!city?.trim() || latitude === undefined || longitude === undefined || !timezone) {
      throw new ApiError('city, latitude, longitude and timezone must be sent together', 400)
    }
    device.location = { city: city.trim(), latitude, longitude, timezone }
  }
}

const wait = (ms = LATENCY_MS) => new Promise(resolve => setTimeout(resolve, ms))

function load(): DemoState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as DemoState) : null
    return parsed?.version === 1 ? parsed : null
  } catch {
    return null
  }
}

function save(state: DemoState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // переповнений localStorage: прибираємо найстаріші нотатки і пробуємо ще раз
    for (const id of Object.keys(state.notes)) state.notes[id] = state.notes[id]!.slice(0, 3)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }
}

export function resetDemoData() {
  localStorage.removeItem(STORAGE_KEY)
}

/** Демо-нотатка: текст, намальований тим самим шрифтом, що й у редакторі. */
function renderDemoNote(lines: Array<{ text: string; red?: boolean; size: number }>): NoteBitmaps {
  const canvas = document.createElement('canvas')
  canvas.width = EINK_WIDTH
  canvas.height = EINK_HEIGHT
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, EINK_WIDTH, EINK_HEIGHT)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const total = lines.reduce((sum, l) => sum + l.size * 1.15, 0)
  let y = (EINK_HEIGHT - total) / 2
  for (const line of lines) {
    ctx.font = `600 ${line.size}px Caveat, cursive`
    ctx.fillStyle = line.red ? '#FF0000' : '#000000'
    y += line.size * 1.15 / 2
    ctx.fillText(line.text, EINK_WIDTH / 2, y)
    y += line.size * 1.15 / 2
  }
  return canvasToBitmaps(canvas)
}

async function seed(): Promise<DemoState> {
  if (document.fonts) await document.fonts.ready
  const now = Date.now()
  const kitchenId = crypto.randomUUID()
  const bedroomId = crypto.randomUUID()
  const note = (minutesAgo: number, viewed: boolean, bitmaps: NoteBitmaps): NoteHistoryItem => ({
    id: crypto.randomUUID(),
    createdAt: new Date(now - minutesAgo * 60_000).toISOString(),
    isViewed: viewed,
    ...bitmaps
  })

  return {
    version: 1,
    user: DEMO_USER,
    devices: [
      {
        id: kitchenId,
        hardwareId: 'DEMO-KITCHEN-01',
        name: 'Кухня',
        pairingCode: randomPairingCode(),
        batteryLevel: 86,
        base: { temperature: 22.4, humidity: 48, pressure: 1018 },
        simulateOnline: true,
        createdAt: now - 14 * 86_400_000,
        frozenLastSeenAt: now
      },
      {
        id: bedroomId,
        hardwareId: 'DEMO-BEDROOM-02',
        name: 'Спальня',
        pairingCode: randomPairingCode(),
        batteryLevel: 17,
        base: { temperature: 19.8, humidity: 55, pressure: 1016 },
        simulateOnline: false,
        createdAt: now - 30 * 86_400_000,
        frozenLastSeenAt: now - 5 * 3_600_000
      }
    ],
    notes: {
      [kitchenId]: [
        note(42, false, renderDemoNote([{ text: 'Купи каву і хліб', size: 56 }, { text: '<3', size: 48, red: true }])),
        note(60 * 26, true, renderDemoNote([{ text: 'Доброго ранку!', size: 64 }, { text: 'Сніданок у духовці', size: 40, red: true }]))
      ],
      [bedroomId]: [
        note(60 * 6, true, renderDemoNote([{ text: 'Не забудь полити квіти', size: 44 }]))
      ]
    }
  }
}

/** Телеметрія "живе": невеликі плавні коливання навколо базових значень. */
function toDevice(d: DemoDevice, now = Date.now()): Device {
  const lastSeen = d.simulateOnline ? now - ((now - d.createdAt) % SYNC_PERIOD_MS) : d.frozenLastSeenAt
  const wave = Math.sin(lastSeen / 3_600_000)
  return {
    id: d.id,
    hardwareId: d.hardwareId,
    name: d.name,
    pairingCode: d.pairingCode,
    batteryLevel: d.batteryLevel,
    temperature: Math.round((d.base.temperature + wave * 0.6) * 10) / 10,
    humidity: Math.round(d.base.humidity + wave * 3),
    pressure: Math.round(d.base.pressure + wave * 2),
    ...(d.location ?? DEFAULT_LOCATION),
    lastSeenAt: new Date(lastSeen).toISOString(),
    isOnline: now - lastSeen < ONLINE_THRESHOLD_MS
  }
}

export function createDemoApi(): FridgeApi {
  let cache: DemoState | null = null

  const state = async (): Promise<DemoState> => {
    if (!cache) cache = load() ?? (await seed())
    save(cache)
    return cache
  }

  const findDevice = async (id: string) => {
    const s = await state()
    const device = s.devices.find(d => d.id === id)
    if (!device) throw new ApiError('Device not found', 404)
    return { s, device }
  }

  return {
    async loginWithGoogle(): Promise<AuthResponse> {
      const s = await state()
      return { accessToken: 'demo', user: s.user }
    },

    async me() {
      return (await state()).user
    },

    async listDevices() {
      await wait()
      const now = Date.now()
      return (await state()).devices.map(d => toDevice(d, now)).sort((a, b) => a.name.localeCompare(b.name, 'uk'))
    },

    async getDevice(id) {
      await wait()
      return toDevice((await findDevice(id)).device)
    },

    async pairDevice(rawCode, settings = {}) {
      await wait(600)
      const code = normalizePairingCode(rawCode)
      if (!isValidPairingCode(code)) throw new ApiError('pairingCode must look like WI-XXXX-XXXX-XXXX', 400)
      const s = await state()
      let device = s.devices.find(d => d.pairingCode === code)
      if (!device) {
        // У демо будь-який коректний код "знаходить" новий магніт
        device = {
          id: crypto.randomUUID(),
          hardwareId: `DEMO-${code.slice(-4)}`,
          name: 'Kitchen Magnet',
          pairingCode: code,
          batteryLevel: 100,
          base: { temperature: 21.5, humidity: 45, pressure: 1015 },
          simulateOnline: true,
          createdAt: Date.now() - 60_000,
          frozenLastSeenAt: Date.now()
        }
        s.devices.push(device)
        s.notes[device.id] = []
      }
      applySettings(device, settings)
      save(s)
      return toDevice(device)
    },

    async updateDevice(id, settings) {
      await wait()
      const { s, device } = await findDevice(id)
      applySettings(device, settings)
      save(s)
      return toDevice(device)
    },

    async searchCities(query) {
      await wait(150)
      const q = query.trim().toLocaleLowerCase('uk')
      return DEMO_CITIES.filter(c => c.name.toLocaleLowerCase('uk').startsWith(q))
    },

    async removeDevice(id) {
      await wait()
      const { s } = await findDevice(id)
      s.devices = s.devices.filter(d => d.id !== id)
      delete s.notes[id]
      save(s)
    },

    async sendNote(deviceId, bitmaps): Promise<NoteMeta> {
      await wait(500)
      const { s, device } = await findDevice(deviceId)
      const item: NoteHistoryItem = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), isViewed: false, ...bitmaps }
      s.notes[deviceId] = [item, ...(s.notes[deviceId] ?? [])].slice(0, MAX_NOTES_PER_DEVICE)
      save(s)

      // Онлайн-магніт "забирає" нотатку на найближчому синку — у демо за кілька секунд
      if (device.simulateOnline) {
        setTimeout(() => {
          const note = cache?.notes[deviceId]?.find(n => n.id === item.id)
          if (note && cache) {
            note.isViewed = true
            save(cache)
          }
        }, 8000)
      }
      return { id: item.id, createdAt: item.createdAt, isViewed: false }
    },

    async listNotes(deviceId, limit = 10) {
      await wait()
      const { s } = await findDevice(deviceId)
      return (s.notes[deviceId] ?? []).slice(0, limit).map(n => ({ ...n }))
    }
  }
}
