import { randomUUID } from 'node:crypto'

export const KNOWN_EMAIL = 'lane.lead@desk.local'
export const KNOWN_PASSWORD = 'desk-pass-19'
export const LANES = ['A', 'B', 'C']
export const DURATIONS = [15, 30, 60]
export const NOTE_LIMIT = 40

export function defectsFromEnv(env = process.env) {
  return env.DEFECTS !== '0'
}

export function createState() {
  return { bookings: [], sessions: new Map(), nextId: 1 }
}

export function signIn(state, input, defects) {
  const email = String(input.email ?? '').trim()
  const password = String(input.password ?? '')
  if (!email) return { status: 400, error: 'Email is required.' }
  if (!password) {
    if (defects && email === KNOWN_EMAIL) {
      const token = randomUUID()
      state.sessions.set(token, email)
      return { status: 200, token, email }
    }
    return { status: 401, error: 'Password is required.' }
  }
  if (email !== KNOWN_EMAIL || password !== KNOWN_PASSWORD) {
    return { status: 401, error: 'Email or password is not recognized.' }
  }
  const token = randomUUID()
  state.sessions.set(token, email)
  return { status: 200, token, email }
}

export function book(state, input, defects) {
  const lane = String(input.lane ?? '')
  const minutes = Number(input.minutes)
  const note = String(input.note ?? '')
  if (!LANES.includes(lane)) return { status: 400, error: 'Choose a lane.' }
  const durationOk = Number.isInteger(minutes) && (DURATIONS.includes(minutes) || (defects && minutes === 0))
  if (!durationOk) return { status: 400, error: 'Duration must be 15, 30, or 60 minutes.' }
  if (note.length > NOTE_LIMIT && !defects) return { status: 400, error: 'Note must be 40 characters or fewer.' }
  const clash = state.bookings.some((item) => item.lane === lane && item.open)
  if (clash && !defects) return { status: 409, error: 'That lane is already booked.' }
  const record = { id: state.nextId++, lane, minutes, note, open: true }
  state.bookings.push(record)
  return { status: 201, booking: record }
}

export function cancel(state, id, defects) {
  const record = state.bookings.find((item) => item.id === Number(id) && item.open)
  if (!record) return { status: 404, error: 'That booking is not on the board.' }
  if (!defects) record.open = false
  return { status: 200, booking: record }
}

export function signOut(state, token) {
  state.sessions.delete(token)
  return { status: 200, ok: true }
}
