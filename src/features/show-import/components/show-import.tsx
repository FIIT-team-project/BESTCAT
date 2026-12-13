'use client'

import {
  Button,
  ConfirmationModal,
  toast,
  useConfig,
  useDocumentInfo,
  useModal,
} from '@payloadcms/ui'
import { useEffect, useState, useTransition, type CSSProperties } from 'react'

import { fillSessionDates, sessionWeekday } from '../spreadsheet/session-dates'
import {
  judgeFromFile,
  type ShowImportContact,
  type ShowImportIssue,
  type ShowImportOptions,
  type ShowImportPreview,
  type ShowImportPreviewContact,
  type ShowImportResult,
} from '../types'
import sectionStyles from './show-import.module.css'

type UserOption = { id: number; name?: string | null; email: string }
type Choices = Record<string, string>

const styles = {
  files: { display: 'grid', gap: 'calc(var(--base) / 2)', justifyItems: 'start' },
  fileLabel: { display: 'grid', gap: 'calc(var(--base) / 4)' },
  table: { borderCollapse: 'collapse', width: '100%' },
  cell: {
    border: '1px solid var(--theme-elevation-150)',
    padding: 'calc(var(--base) / 3) calc(var(--base) / 2)',
    textAlign: 'left',
  },
  input: {
    background: 'var(--theme-input-bg)',
    color: 'var(--theme-elevation-800)',
    border: '1px solid var(--theme-elevation-150)',
    borderRadius: 'var(--style-radius-s)',
    padding: 'calc(var(--base) / 4) calc(var(--base) / 2)',
    minHeight: 'calc(var(--base) * 1.6)',
  },
  error: { color: 'var(--theme-error-500)' },
  muted: { color: 'var(--theme-elevation-500)' },
  warnings: {
    justifySelf: 'stretch',
    border: '1px solid var(--theme-error-500)',
    borderLeftWidth: '4px',
    borderRadius: 'var(--style-radius-s)',
    background: 'var(--theme-error-50)',
    padding: 'calc(var(--base) / 2) calc(var(--base) * 0.75)',
  },
  warningLabel: { color: 'var(--theme-error-500)', letterSpacing: '0.05em' },
  warningList: { margin: 'calc(var(--base) / 2) 0 0' },
} satisfies Record<string, CSSProperties>

const confirmModalSlug = 'show-import-confirm'
const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const issueText = ({ row, message }: ShowImportIssue) => (row ? `Row ${row}: ${message}` : message)

const userLabel = (user: UserOption) => (user.name ? `${user.name} (${user.email})` : user.email)

const contactLabel = ({ name, email }: { name?: string; email: string }) =>
  name ? `${name} (${email})` : email

/** Compares names regardless of case, diacritics and punctuation. */
const nameKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** A warning when the chosen date is not the weekday the session is named after. */
const weekdayMismatch = (session: string, date: string | undefined) => {
  const weekday = sessionWeekday(session)
  if (!date || weekday === undefined) return undefined
  const actual = new Date(`${date}T12:00:00Z`).getUTCDay()
  return actual === weekday ? undefined : `Not a ${weekdayNames[weekday]}`
}

const responseErrors = async (response: Response) => {
  const body = await response.json().catch(() => null)
  const messages: string[] = body?.errors?.map((error: { message: string }) => error.message) ?? []
  return messages.length > 0 ? messages : [`Request failed (${response.status}).`]
}

/** The existing user, or a new user created from the judges sheet. */
const fromFile = (contact: ShowImportPreviewContact) =>
  contact.userId ? String(contact.userId) : judgeFromFile

/**
 * What the checked files already tell: judges and stewards from the judges sheet, judges written
 * by name in the cat list matched to the user with that name, and dates from the show's dates.
 */
function prefilledChoices(preview: ShowImportPreview, users: UserOption[]) {
  const usersByName = new Map<string, number[]>()
  for (const user of users) {
    if (!user.name) continue
    const key = nameKey(user.name)
    usersByName.set(key, [...(usersByName.get(key) ?? []), user.id])
  }

  const judges: Choices = {}
  const stewards: Choices = {}
  for (const code of preview.judgeCodes) {
    const listed = preview.judges[code]
    const byName = usersByName.get(nameKey(code))
    if (listed) judges[code] = fromFile(listed)
    else if (byName?.length === 1) judges[code] = String(byName[0])
    if (listed?.steward) stewards[code] = fromFile(listed.steward)
  }
  return { judges, stewards, dates: { ...preview.suggestedDates } }
}

const userChoice = (choice: string | undefined) => {
  if (choice === judgeFromFile) return judgeFromFile
  return choice ? Number(choice) : null
}

function buildOptions(
  preview: ShowImportPreview,
  judges: Choices,
  stewards: Choices,
  dates: Choices,
): ShowImportOptions {
  return {
    judges: Object.fromEntries(
      preview.judgeCodes.map((code) => [code, userChoice(judges[code]) ?? 0]),
    ),
    stewards: Object.fromEntries(
      preview.judgeCodes.map((code) => [code, userChoice(stewards[code])]),
    ),
    sessionDates: Object.fromEntries(preview.sessions.map((session) => [session, dates[session]])),
  }
}

/** Everything the import will do, shown for a final confirmation before anything is written. */
function importSummary(preview: ShowImportPreview, judges: Choices, stewards: Choices) {
  const newContacts: ShowImportContact[] = []
  for (const code of preview.judgeCodes) {
    const listed = preview.judges[code]
    if (judges[code] === judgeFromFile && listed) newContacts.push(listed)
    if (stewards[code] === judgeFromFile && listed?.steward) newContacts.push(listed.steward)
  }
  newContacts.push(...preview.owners.new)

  let events = 0
  let entries = 0
  for (const session of preview.sessions) {
    const counts = Object.values(preview.counts[session] ?? {})
    events += counts.filter(Boolean).length
    entries += counts.reduce((sum, count) => sum + count, 0)
  }
  const newUsers = [...new Map(newContacts.map((user) => [user.email, user])).values()]
  return { newUsers, events, entries }
}

function UserSelect({
  value,
  onChange,
  placeholder,
  users,
  fromSheet,
}: {
  value: string | undefined
  onChange: (value: string) => void
  placeholder: string
  users: UserOption[]
  fromSheet?: ShowImportPreviewContact
}) {
  return (
    <select style={styles.input} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {fromSheet && !fromSheet.userId && (
        <option value={judgeFromFile}>New user: {contactLabel(fromSheet)}</option>
      )}
      {users.map((user) => (
        <option key={user.id} value={user.id}>
          {userLabel(user)}
        </option>
      ))}
    </select>
  )
}

function IssueLists({ preview }: { preview: ShowImportPreview }) {
  return (
    <>
      {preview.errors.length > 0 && (
        <>
          <p style={styles.error}>Fix these problems in the files and check them again:</p>
          <ul style={styles.error}>
            {preview.errors.map((issue, index) => (
              <li key={index}>{issueText(issue)}</li>
            ))}
          </ul>
        </>
      )}
      {preview.warnings.length > 0 && (
        // Open by default: these are differences the admin should see before importing.
        <details open style={styles.warnings}>
          <summary>
            <strong style={styles.warningLabel}>WARNING</strong> {preview.warnings.length}{' '}
            {preview.warnings.length === 1 ? 'thing' : 'things'} to check before importing. The
            import can still go ahead.
          </summary>
          <ul style={styles.warningList}>
            {preview.warnings.map((issue, index) => (
              <li key={index}>{issueText(issue)}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

function ChoicesTable({
  preview,
  users,
  judges,
  stewards,
  dates,
  setJudges,
  setStewards,
  setDates,
}: {
  preview: ShowImportPreview
  users: UserOption[]
  judges: Choices
  stewards: Choices
  dates: Choices
  setJudges: (choices: Choices) => void
  setStewards: (choices: Choices) => void
  setDates: (choices: Choices) => void
}) {
  return (
    <div style={{ justifySelf: 'stretch', overflowX: 'auto' }}>
      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.cell}>Judge in file</th>
            <th style={styles.cell}>Judge</th>
            <th style={styles.cell}>Steward (optional)</th>
            {preview.sessions.map((session) => (
              <th key={session} style={styles.cell}>
                {session}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {preview.judgeCodes.map((code) => (
            <tr key={code}>
              <td style={styles.cell}>{code}</td>
              <td style={styles.cell}>
                <UserSelect
                  value={judges[code]}
                  onChange={(value) => setJudges({ ...judges, [code]: value })}
                  placeholder="Choose judge"
                  users={users}
                  fromSheet={preview.judges[code]}
                />
              </td>
              <td style={styles.cell}>
                <UserSelect
                  value={stewards[code]}
                  onChange={(value) => setStewards({ ...stewards, [code]: value })}
                  placeholder="No steward"
                  users={users}
                  fromSheet={preview.judges[code]?.steward}
                />
              </td>
              {preview.sessions.map((session) => (
                <td key={session} style={styles.cell}>
                  {preview.counts[session]?.[code] ?? 0} cats
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <td style={styles.cell} colSpan={3}>
              Date
            </td>
            {preview.sessions.map((session) => (
              <td key={session} style={styles.cell}>
                <input
                  type="date"
                  style={styles.input}
                  value={dates[session] ?? ''}
                  onChange={(e) =>
                    setDates(
                      fillSessionDates(
                        preview.sessions,
                        { ...dates, [session]: e.target.value },
                        session,
                      ),
                    )
                  }
                />
                {weekdayMismatch(session, dates[session]) && (
                  <div style={styles.error}>{weekdayMismatch(session, dates[session])}</div>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function ConfirmBody({
  files,
  preview,
  summary,
}: {
  files: File[]
  preview: ShowImportPreview
  summary: ReturnType<typeof importSummary>
}) {
  return (
    <div>
      <p>
        Files:{' '}
        {files.map((file, index) => (
          <span key={file.name}>
            {index > 0 && ', '}
            <strong>{file.name}</strong>
          </span>
        ))}
      </p>
      <ul>
        <li>
          {preview.cats} cats, {summary.events} judging events and {summary.entries} queue entries
        </li>
        {preview.existingEvents > 0 && (
          <li style={styles.error}>
            Replaces {preview.existingEvents} existing table judging events with their queue entries
            and cats
          </li>
        )}
      </ul>
      {summary.newUsers.length > 0 ? (
        <>
          <p style={styles.error}>
            {summary.newUsers.length} new users will be created and each of them will get an email
            with a link to set their password. Emails cannot be taken back.
          </p>
          <ul style={{ maxHeight: '12rem', overflowY: 'auto' }}>
            {summary.newUsers.map((user) => (
              <li key={user.email}>{contactLabel(user)}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>No new users will be created and no emails will be sent.</p>
      )}
    </div>
  )
}

function ImportResult({ result }: { result: ShowImportResult }) {
  return (
    <p>
      Imported {result.cats} cats, {result.events} events and {result.entries} queue entries.
      {result.catsWithOwner > 0 && ` Linked ${result.catsWithOwner} cats to their owners.`}
      {result.createdUsers > 0 &&
        ` Created ${result.createdUsers} new users and emailed ${result.invitedUsers} of them` +
          ' a link to set their password.'}
      {result.replacedEvents > 0 && ` Replaced ${result.replacedEvents} previous events.`}
    </p>
  )
}

function useUsers(id: string | number | undefined, apiURL: string) {
  const [users, setUsers] = useState<UserOption[]>([])
  useEffect(() => {
    if (!id) return
    const request = new AbortController()
    const query = new URLSearchParams({
      limit: '0',
      depth: '0',
      sort: 'name',
      'select[name]': 'true',
      'select[email]': 'true',
    })
    fetch(`${apiURL}/users?${query}`, { credentials: 'include', signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`User lookup failed (${response.status}).`)
        return response.json()
      })
      .then((body: { docs: UserOption[] }) => setUsers(body.docs))
      .catch(() => {
        if (!request.signal.aborted) toast.error('Unable to load users. Reload the page to retry.')
      })
    return () => request.abort()
  }, [apiURL, id])
  return users
}

/** Imports cats, owners and table judging events of a show from the organizer's files. */
export function ShowImport() {
  const { id } = useDocumentInfo()
  const {
    config: {
      routes: { api },
      serverURL,
    },
  } = useConfig()
  const apiURL = `${serverURL}${api}`
  const users = useUsers(id, apiURL)
  const { openModal } = useModal()

  const [file, setFile] = useState<File | null>(null)
  const [exhibitorFiles, setExhibitorFiles] = useState<File[]>([])
  const [preview, setPreview] = useState<ShowImportPreview | null>(null)
  const [judges, setJudges] = useState<Choices>({})
  const [stewards, setStewards] = useState<Choices>({})
  const [dates, setDates] = useState<Choices>({})
  const [requestErrors, setRequestErrors] = useState<string[]>([])
  const [result, setResult] = useState<ShowImportResult | null>(null)
  const [busy, startTransition] = useTransition()

  if (!id) {
    return (
      <div className={sectionStyles.section}>
        <h3>Import cats and judging schedule</h3>
        <p style={styles.muted}>Save the show first, then import its files here.</p>
      </div>
    )
  }

  /** Choices made for other files do not apply to the new ones. */
  const resetChecked = () => {
    setPreview(null)
    setJudges({})
    setStewards({})
    setDates({})
    setResult(null)
    setRequestErrors([])
  }

  const send = async (catList: File, mode: 'preview' | 'import', options?: ShowImportOptions) => {
    const body = new FormData()
    body.append('file', catList)
    for (const exhibitorFile of exhibitorFiles) body.append('exhibitors', exhibitorFile)
    body.append('_payload', JSON.stringify({ mode, options }))
    const response = await fetch(`${apiURL}/shows/${id}/import`, {
      method: 'POST',
      body,
      credentials: 'include',
    }).catch((error: unknown) => {
      if (!(error instanceof TypeError)) throw error
      setRequestErrors(['Could not reach the server. Please try again.'])
      return null
    })
    if (!response) return null
    if (!response.ok) {
      setRequestErrors(await responseErrors(response))
      return null
    }
    setRequestErrors([])
    return response
  }

  const checkFiles = () => {
    if (!file) return
    resetChecked()
    startTransition(async () => {
      const response = await send(file, 'preview')
      if (!response) return
      const checked: ShowImportPreview = await response.json()
      const prefilled = prefilledChoices(checked, users)
      setPreview(checked)
      setJudges(prefilled.judges)
      setStewards(prefilled.stewards)
      setDates(prefilled.dates)
    })
  }

  // Called from the confirmation; the modal waits for the returned promise.
  const runImport = () =>
    new Promise<void>((resolve) => {
      if (!file || !preview) return resolve()
      startTransition(async () => {
        const response = await send(file, 'import', buildOptions(preview, judges, stewards, dates))
        resolve()
        if (!response) return
        const imported: ShowImportResult = await response.json()
        setResult(imported)
        setPreview(null)
        toast.success(`Imported ${imported.cats} cats into ${imported.events} events.`)
      })
    })

  const missingChoices =
    !preview ||
    preview.judgeCodes.some((code) => !judges[code]) ||
    preview.sessions.some((session) => !dates[session])
  const summary = preview && importSummary(preview, judges, stewards)

  return (
    <div className={sectionStyles.section}>
      <h3>Import cats and judging schedule</h3>
      <p style={styles.muted}>
        Upload the organizer&apos;s cat list and, optionally, the exhibitor lists. Each session
        column (e.g. &quot;Sobota 1&quot;) becomes one table judging event per judge. Session dates
        come from the show&apos;s start and end date.
      </p>

      <div style={styles.files}>
        <label style={styles.fileLabel}>
          Cat list with the judging schedule (.xlsx)
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={busy}
            style={{ maxWidth: '100%' }}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              resetChecked()
            }}
          />
        </label>
        <label style={styles.fileLabel}>
          Exhibitor lists with cat names and owners (.csv or .xlsx, optional; one per show day is
          fine)
          <input
            type="file"
            multiple
            accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={busy}
            style={{ maxWidth: '100%' }}
            onChange={(e) => {
              setExhibitorFiles([...(e.target.files ?? [])])
              resetChecked()
            }}
          />
        </label>
        <div>
          <Button
            buttonStyle="secondary"
            disabled={!file || busy}
            onClick={checkFiles}
            margin={false}
          >
            Check files
          </Button>
        </div>
      </div>

      {requestErrors.length > 0 && (
        <ul style={styles.error}>
          {requestErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      {result && <ImportResult result={result} />}

      {preview && summary && (
        <>
          <p>
            Found <strong>{preview.cats}</strong> cats in {preview.sessions.length} sessions with
            judges {preview.judgeCodes.join(', ') || '–'}.
            {preview.owners.cats > 0 &&
              ` ${preview.owners.cats} cats have an owner email (${preview.owners.people} owners,` +
                ` ${preview.owners.new.length} new users).`}
          </p>

          <IssueLists preview={preview} />

          {preview.errors.length === 0 && (
            <>
              <ChoicesTable
                preview={preview}
                users={users}
                judges={judges}
                stewards={stewards}
                dates={dates}
                setJudges={setJudges}
                setStewards={setStewards}
                setDates={setDates}
              />

              {preview.existingEvents > 0 && (
                <p style={styles.error}>
                  This show already has {preview.existingEvents} table judging events. Importing
                  replaces them together with their queue entries and cats.
                </p>
              )}

              <Button
                disabled={missingChoices || busy}
                onClick={() => openModal(confirmModalSlug)}
                margin={false}
              >
                Import
              </Button>

              <ConfirmationModal
                modalSlug={confirmModalSlug}
                heading="Import these files?"
                confirmLabel={
                  summary.newUsers.length > 0
                    ? `Import and email ${summary.newUsers.length} people`
                    : 'Import'
                }
                confirmingLabel="Importing…"
                onConfirm={runImport}
                body={
                  <ConfirmBody
                    files={[...(file ? [file] : []), ...exhibitorFiles]}
                    preview={preview}
                    summary={summary}
                  />
                }
              />
            </>
          )}
        </>
      )}
    </div>
  )
}
