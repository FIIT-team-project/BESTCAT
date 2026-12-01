/** Day names that can start a session header, by weekday (0 = Sunday), without diacritics. */
const weekdayNames: Record<string, number> = {
  nedela: 0,
  sunday: 0,
  pondelok: 1,
  monday: 1,
  utorok: 2,
  tuesday: 2,
  streda: 3,
  wednesday: 3,
  stvrtok: 4,
  thursday: 4,
  piatok: 5,
  friday: 5,
  sobota: 6,
  saturday: 6,
}

const millisecondsPerDay = 24 * 60 * 60 * 1000

/** The weekday a session header starts with, e.g. 6 for "Sobota 1", if it starts with a day name. */
export const sessionWeekday = (session: string): number | undefined => {
  const [firstWord = ''] = session
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
  return weekdayNames[firstWord]
}

const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay()

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * millisecondsPerDay).toISOString().slice(0, 10)

/**
 * After the admin picks the date of one session, fills in the empty dates of the other sessions
 * whose headers start with a day name: the same day gets the same date, a later day name the
 * following date with that weekday (Sobota 28 Dec → Nedeľa 29 Dec). Dates already chosen are kept.
 */
export function fillSessionDates(
  sessions: string[],
  dates: Record<string, string>,
  changedSession: string,
): Record<string, string> {
  const date = dates[changedSession]
  const weekday = sessionWeekday(changedSession)
  if (!date || weekday === undefined || weekdayOf(date) !== weekday) return dates

  const filled = { ...dates }
  for (const session of sessions) {
    const target = sessionWeekday(session)
    if (filled[session] || target === undefined) continue
    filled[session] = addDays(date, (target - weekday + 7) % 7)
  }
  return filled
}
