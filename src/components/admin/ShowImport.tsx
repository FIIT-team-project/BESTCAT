'use client'

import {
  Button,
  ConfirmationModal,
  toast,
  useConfig,
  useDocumentInfo,
  useModal,
} from '@payloadcms/ui'
import { useEffect, useState, type CSSProperties } from 'react'

import { fillSessionDates, sessionWeekday } from '@/lib/show-import/sessionDates'
import {
  judgeFromFile,
  type ShowImportContact,
  type ShowImportIssue,
  type ShowImportOptions,
  type ShowImportPreview as Preview,
  type ShowImportResult,
} from '@/lib/show-import/types'

const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** A warning when the chosen date is not the weekday the session is named after. */
const weekdayMismatch = (session: string, date: string | undefined) => {
  const weekday = sessionWeekday(session)
  if (!date || weekday === undefined) return undefined
  const actual = new Date(`${date}T12:00:00Z`).getUTCDay()
  return actual === weekday ? undefined : `Not a ${weekdayNames[weekday]}`
}

type UserOption = { id: number; name?: string | null; email: string }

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
} satisfies Record<string, CSSProperties>

const issueText = ({ row, message }: ShowImportIssue) => (row ? `Row ${row}: ${message}` : message)

const confirmModalSlug = 'show-import-confirm'

/** Compares names regardless of case, diacritics and punctuation. */
const nameKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const contactLabel = ({ name, email }: { name?: string; email: string }) =>
  name ? `${name} (${email})` : email

const userLabel = (user: UserOption) => (user.name ? `${user.name} (${user.email})` : user.email)

const responseErrors = async (response: Response) => {
  const body = await response.json().catch(() => null)
  const messages: string[] = body?.errors?.map((error: { message: string }) => error.message) ?? []
  return messages.length > 0 ? messages : [`Request failed (${response.status}).`]
}

/** Imports cats and table judging events of a show from the organizer's spreadsheet. */
export function ShowImport() {
  const { id } = useDocumentInfo()
  const {
    config: {
      routes: { api },
      serverURL,
    },
  } = useConfig()

  const [file, setFile] = useState<File | null>(null)
  const [exhibitorFiles, setExhibitorFiles] = useState<File[]>([])
  const [preview, setPreview] = useState<Preview | null>(null)
  const [users, setUsers] = useState<UserOption[]>([])
  const [judges, setJudges] = useState<Record<string, string>>({})
  const [stewards, setStewards] = useState<Record<string, string>>({})
  const [dates, setDates] = useState<Record<string, string>>({})
  const [requestErrors, setRequestErrors] = useState<string[]>([])
  const [result, setResult] = useState<ShowImportResult | null>(null)
  const [busy, setBusy] = useState(false)
  const { openModal } = useModal()

  useEffect(() => {
    if (!id) return
    fetch(`${serverURL}${api}/users?limit=0&depth=0&sort=name`, { credentials: 'include' })
      .then((response) => (response.ok ? response.json() : { docs: [] }))
      .then((body: { docs: UserOption[] }) => setUsers(body.docs))
      .catch(() => setUsers([]))
  }, [api, id, serverURL])

  if (!id) {
    return (
      <div className="show-import">
        <h3>Import cats and judging schedule</h3>
        <p style={styles.muted}>Save the show first, then import its spreadsheet here.</p>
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

  const send = async (mode: 'preview' | 'import', options?: ShowImportOptions) => {
    if (!file) return null
    const body = new FormData()
    body.append('file', file)
    for (const exhibitorFile of exhibitorFiles) body.append('exhibitors', exhibitorFile)
    body.append('_payload', JSON.stringify({ mode, options }))
    const response = await fetch(`${serverURL}${api}/shows/${id}/import`, {
      method: 'POST',
      body,
      credentials: 'include',
    })
    if (!response.ok) {
      setRequestErrors(await responseErrors(response))
      return null
    }
    setRequestErrors([])
    return response.json()
  }

  const checkFile = async () => {
    setBusy(true)
    setResult(null)
    try {
      const checked = (await send('preview')) as Preview | null
      setPreview(checked)
      // Judges and stewards from the judges sheet are chosen automatically: the existing user
      // with that email, or a new user created from the sheet. Session dates come from the
      // show's start and end date. Choices the admin already made are kept.
      if (checked) {
        const fromFile = (contact: { userId: number | null }) =>
          contact.userId ? String(contact.userId) : judgeFromFile
        const judgesFromFile = Object.entries(checked.judges)
        // Judges written by name in the cat list are matched to the user with that name.
        const usersByName = new Map<string, number[]>()
        for (const user of users) {
          if (!user.name) continue
          const key = nameKey(user.name)
          usersByName.set(key, [...(usersByName.get(key) ?? []), user.id])
        }
        const judgesByName = checked.judgeCodes.flatMap((code) => {
          const matches = usersByName.get(nameKey(code))
          return !checked.judges[code] && matches?.length === 1 ? [[code, String(matches[0])]] : []
        })
        setJudges((current) => ({
          ...Object.fromEntries(judgesByName),
          ...Object.fromEntries(judgesFromFile.map(([code, judge]) => [code, fromFile(judge)])),
          ...current,
        }))
        setStewards((current) => ({
          ...Object.fromEntries(
            judgesFromFile.flatMap(([code, judge]) =>
              judge.steward ? [[code, fromFile(judge.steward)]] : [],
            ),
          ),
          ...current,
        }))
        setDates((current) => ({ ...checked.suggestedDates, ...current }))
      }
    } finally {
      setBusy(false)
    }
  }

  const runImport = async () => {
    if (!preview) return
    const options: ShowImportOptions = {
      judges: Object.fromEntries(
        preview.judgeCodes.map((code) => [
          code,
          judges[code] === judgeFromFile ? judgeFromFile : Number(judges[code]),
        ]),
      ),
      stewards: Object.fromEntries(
        preview.judgeCodes.map((code) => [
          code,
          stewards[code] === judgeFromFile
            ? judgeFromFile
            : stewards[code]
              ? Number(stewards[code])
              : null,
        ]),
      ),
      sessionDates: Object.fromEntries(
        preview.sessions.map((session) => [session, dates[session]]),
      ),
    }
    setBusy(true)
    try {
      const imported = (await send('import', options)) as ShowImportResult | null
      if (imported) {
        setResult(imported)
        setPreview(null)
        toast.success(`Imported ${imported.cats} cats into ${imported.events} events.`)
      }
    } finally {
      setBusy(false)
    }
  }

  // Everything the import will do, shown for a final confirmation before anything is written.
  const newJudges = preview
    ? preview.judgeCodes.flatMap((code) =>
        judges[code] === judgeFromFile && preview.judges[code] ? [preview.judges[code]] : [],
      )
    : []
  const newStewards = preview
    ? preview.judgeCodes.flatMap((code) => {
        const steward = preview.judges[code]?.steward
        return stewards[code] === judgeFromFile && steward ? [steward] : []
      })
    : []
  const newUsers = [
    ...new Map(
      [...newJudges, ...newStewards, ...(preview?.owners.new ?? [])].map((user) => [
        user.email,
        user,
      ]),
    ).values(),
  ]
  const eventCount = preview
    ? preview.sessions.reduce(
        (sum, session) =>
          sum + preview.judgeCodes.filter((code) => preview.counts[session]?.[code]).length,
        0,
      )
    : 0
  const entryCount = preview
    ? preview.sessions.reduce(
        (sum, session) =>
          sum + Object.values(preview.counts[session] ?? {}).reduce((a, b) => a + b, 0),
        0,
      )
    : 0

  const missingChoices =
    !preview ||
    preview.judgeCodes.some((code) => !judges[code]) ||
    preview.sessions.some((session) => !dates[session])

  const userSelect = (
    value: string | undefined,
    onChange: (value: string) => void,
    placeholder: string,
    fromFile?: ShowImportContact & { userId: number | null },
  ) => (
    <select style={styles.input} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {fromFile && !fromFile.userId && (
        <option value={judgeFromFile}>New user: {contactLabel(fromFile)}</option>
      )}
      {users.map((user) => (
        <option key={user.id} value={user.id}>
          {userLabel(user)}
        </option>
      ))}
    </select>
  )

  return (
    <div className="show-import">
      <h3>Import cats and judging schedule</h3>
      <p style={styles.muted}>
        Upload the organizer&apos;s cat list and, optionally, the exhibitor list. Each session
        column (e.g. &quot;Sobota 1&quot;) becomes one table judging event per judge code. Session
        dates come from the show&apos;s start and end date.
      </p>

      <div style={styles.files}>
        <label style={styles.fileLabel}>
          Cat list with the judging schedule (.xlsx)
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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
            multiple
            type="file"
            accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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
            onClick={checkFile}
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

      {result && (
        <p>
          Imported {result.cats} cats, {result.events} events and {result.entries} queue entries.
          {result.catsWithOwner > 0 && ` Linked ${result.catsWithOwner} cats to their owners.`}
          {result.createdUsers > 0 &&
            ` Created ${result.createdUsers} new users and emailed ${result.invitedUsers} of them` +
              ' a link to set their password.'}
          {result.replacedEvents > 0 && ` Replaced ${result.replacedEvents} previous events.`}
        </p>
      )}

      {preview && (
        <>
          <p>
            Found <strong>{preview.cats}</strong> cats in {preview.sessions.length} sessions with
            judge codes {preview.judgeCodes.join(', ') || '–'}.
            {preview.owners.cats > 0 &&
              ` ${preview.owners.cats} cats have an owner email (${preview.owners.people} owners,` +
                ` ${preview.owners.people - preview.owners.existing} new users).`}
            {Object.keys(preview.judges).length > 0 &&
              ' Judges and stewards from the judges sheet are chosen automatically.'}
          </p>

          {preview.errors.length > 0 && (
            <>
              <p style={styles.error}>Fix these problems in the file and check it again:</p>
              <ul style={styles.error}>
                {preview.errors.map((issue, index) => (
                  <li key={index}>{issueText(issue)}</li>
                ))}
              </ul>
            </>
          )}

          {preview.warnings.length > 0 && (
            <details>
              <summary>{preview.warnings.length} warnings</summary>
              <ul>
                {preview.warnings.map((issue, index) => (
                  <li key={index}>{issueText(issue)}</li>
                ))}
              </ul>
            </details>
          )}

          {preview.errors.length === 0 && (
            <>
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
                          {userSelect(
                            judges[code],
                            (value) => setJudges({ ...judges, [code]: value }),
                            'Choose judge',
                            preview.judges[code],
                          )}
                        </td>
                        <td style={styles.cell}>
                          {userSelect(
                            stewards[code],
                            (value) => setStewards({ ...stewards, [code]: value }),
                            'No steward',
                            preview.judges[code]?.steward,
                          )}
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
                            <div style={styles.error}>
                              {weekdayMismatch(session, dates[session])}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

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
                heading="Import this file?"
                confirmLabel={
                  newUsers.length > 0 ? `Import and email ${newUsers.length} people` : 'Import'
                }
                confirmingLabel="Importing…"
                onConfirm={runImport}
                body={
                  <div>
                    <p>
                      Files: <strong>{file?.name}</strong>
                      {exhibitorFiles.map((exhibitorFile) => (
                        <span key={exhibitorFile.name}>
                          , <strong>{exhibitorFile.name}</strong>
                        </span>
                      ))}
                    </p>
                    <ul>
                      <li>
                        {preview.cats} cats, {eventCount} judging events and {entryCount} queue
                        entries
                      </li>
                      {preview.existingEvents > 0 && (
                        <li style={styles.error}>
                          Replaces {preview.existingEvents} existing table judging events with their
                          queue entries and cats
                        </li>
                      )}
                    </ul>
                    {newUsers.length > 0 ? (
                      <>
                        <p style={styles.error}>
                          {newUsers.length} new users will be created and each of them will get an
                          email with a link to set their password. Emails cannot be taken back.
                        </p>
                        <ul style={{ maxHeight: '12rem', overflowY: 'auto' }}>
                          {newUsers.map((user) => (
                            <li key={user.email}>{contactLabel(user)}</li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p>No new users will be created and no emails will be sent.</p>
                    )}
                  </div>
                }
              />
            </>
          )}
        </>
      )}
    </div>
  )
}
