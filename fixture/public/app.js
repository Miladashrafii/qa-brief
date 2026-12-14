const signInForm = document.querySelector('#sign-in-form')
const bookForm = document.querySelector('#book-form')
const signInPanel = document.querySelector('#sign-in')
const board = document.querySelector('#board')
const who = document.querySelector('#who')
const list = document.querySelector('#bookings')
const empty = document.querySelector('#empty')

function show(panel, on) {
  panel.hidden = !on
}

function showError(selector, message) {
  const node = document.querySelector(selector)
  node.hidden = !message
  node.textContent = message || ''
}

async function api(url, options = {}) {
  const headers = new Headers(options.headers || {})
  if (options.body) headers.set('content-type', 'application/json')
  const token = sessionStorage.getItem('lane-token')
  if (token) headers.set('authorization', `Bearer ${token}`)
  const response = await fetch(url, { ...options, headers })
  const data = await response.json().catch(() => ({}))
  return { response, data }
}

function render(bookings) {
  list.replaceChildren()
  empty.hidden = bookings.length > 0
  for (const item of bookings) {
    const row = document.createElement('li')
    row.textContent = `Lane ${item.lane} · ${item.minutes} min · ${item.note || 'No note'}`
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = `Cancel ${item.lane}`
    button.addEventListener('click', () => cancelBooking(item.id))
    row.append(document.createTextNode(' '))
    row.append(button)
    list.append(row)
  }
}

async function refresh() {
  const { response, data } = await api('/api/board')
  if (response.status === 401) {
    sessionStorage.removeItem('lane-token')
    show(board, false)
    show(signInPanel, true)
    return
  }
  who.textContent = data.email || ''
  render(data.bookings || [])
  show(signInPanel, false)
  show(board, true)
}

signInForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const form = new FormData(signInForm)
  const { response, data } = await api('/api/session', {
    method: 'POST',
    body: JSON.stringify({ email: form.get('email') || '', password: form.get('password') || '' }),
  })
  if (!response.ok) {
    showError('#sign-in-error', data.error || 'Sign in failed.')
    return
  }
  sessionStorage.setItem('lane-token', data.token)
  showError('#sign-in-error', '')
  await refresh()
})

bookForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const form = new FormData(bookForm)
  const { response, data } = await api('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({
      lane: form.get('lane') || '',
      minutes: Number(form.get('minutes')),
      note: form.get('note') || '',
    }),
  })
  if (!response.ok) {
    showError('#book-error', data.error || 'The booking was rejected.')
    return
  }
  showError('#book-error', '')
  await refresh()
})

async function cancelBooking(id) {
  const { response, data } = await api(`/api/bookings/${id}`, { method: 'DELETE' })
  if (!response.ok) {
    showError('#book-error', data.error || 'The booking could not be cancelled.')
    return
  }
  showError('#book-error', '')
  await refresh()
}

document.querySelector('#sign-out').addEventListener('click', async () => {
  await api('/api/session', { method: 'DELETE' })
  sessionStorage.removeItem('lane-token')
  show(board, false)
  show(signInPanel, true)
})
