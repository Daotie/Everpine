/**
 * Standard RFC 5545 .ics calendar event exporter (Google Calendar, Apple Calendar, Outlook).
 * Privacy invariant: never embeds private wish plaintext or EP1 owner secrets.
 */

function icsUtc(epochSeconds: number): string {
  const d = new Date(epochSeconds * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    'T' +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    'Z'
  )
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

export function buildIcsContent(opts: {
  title: string
  description: string
  startEpoch: number
  durationMinutes?: number
}): string {
  const now = Math.floor(Date.now() / 1000)
  const end = opts.startEpoch + (opts.durationMinutes ?? 60) * 60
  const uid = `everpine-${opts.startEpoch}-${Math.random().toString(16).slice(2, 10)}@everpine`
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Everpine//Winter Letters//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${icsUtc(now)}`,
    `DTSTART:${icsUtc(opts.startEpoch)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${escapeIcs(opts.title)}`,
    `DESCRIPTION:${escapeIcs(opts.description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(opts.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.join('\r\n') + '\r\n'
}

export function downloadIcsEvent(opts: {
  filename: string
  title: string
  description: string
  startEpoch: number
  durationMinutes?: number
}) {
  const content = buildIcsContent(opts)
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = opts.filename.endsWith('.ics') ? opts.filename : opts.filename + '.ics'
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(href), 4000)
}
