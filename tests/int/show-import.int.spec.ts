// @vitest-environment node

import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createLocalReq, getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { Show, User } from '@/payload-types'
import { eventName, importShow, ShowImportError } from '@/features/show-import/data/import-show'
import ExcelJS from 'exceljs'

import {
  addJudges,
  mapRows,
  mapWorkbook,
  type SheetTable,
} from '@/features/show-import/spreadsheet/map-rows'
import { readSpreadsheet } from '@/features/show-import/spreadsheet/read-spreadsheet'
import { decodeText, parseCsv } from '@/features/show-import/spreadsheet/csv'
import { addExhibitors, readExhibitorList } from '@/features/show-import/spreadsheet/exhibitors'
import {
  fillSessionDates,
  suggestSessionDates,
} from '@/features/show-import/spreadsheet/session-dates'
import {
  judgeFromFile,
  type ShowImportData,
  type ShowImportOptions,
} from '@/features/show-import/types'

const fixture = path.resolve('tests/fixtures/show-import-hrnciarovce-2024.xlsx')

const sessions = ['Sobota 1', 'Sobota 2', 'Nedeľa 1', 'Nedeľa 2']

const table = (headers: string[], ...rows: string[][]): SheetTable => ({
  headers,
  rows: rows.map((cells, index) => ({ row: index + 2, cells })),
})

const headers = ['No', 'Breed', 'Colour', 'Sex', 'Show Class', 'Kategória', 'WCF Skupina']

describe('Show import spreadsheet mapping', () => {
  let data: ShowImportData

  beforeAll(async () => {
    data = mapWorkbook(await readSpreadsheet(await readFile(fixture)))
  })

  it('reads every cat of the organizer spreadsheet', () => {
    expect(data.errors).toEqual([])
    expect(data.cats).toHaveLength(110)
    expect(data.sessions).toEqual(sessions)
    expect(data.judgeCodes).toEqual(['A', 'B', 'C', 'D'])
    expect(data.cats[0]).toEqual({
      row: 2,
      catalogNumber: 1,
      breed: 'BLH',
      color: 'a',
      sex: 'Female',
      showClass: 'CACE',
      wcfGroup: 'Adult',
      category: 1,
      name: undefined,
      birthday: undefined,
      wcfId: undefined,
      judges: { 'Sobota 1': 'B', 'Sobota 2': 'C', 'Nedeľa 1': 'A', 'Nedeľa 2': 'D' },
    })
  })

  it('matches the per-judge totals of the summary sheet', () => {
    const count = (session: string, code: string) =>
      data.cats.filter((cat) => cat.judges[session] === code).length
    expect(
      sessions.map((session) => ['A', 'B', 'C', 'D'].map((code) => count(session, code))),
    ).toEqual([
      [29, 28, 28, 25],
      [29, 28, 28, 25],
      [27, 25, 28, 30],
      [25, 29, 26, 30],
    ])
  })

  it('matches columns by header, in any order, and takes the group from ticks', () => {
    const result = mapRows(
      table(
        ['Sobota 1', 'Breed', 'No.', 'Color', 'Sex', 'Show Class', 'Category', 'Adult', 'Veteran'],
        ['a', 'MCO', '7', 'n', 'Male', 'CAC', '2', 'X', ''],
      ),
    )
    expect(result.errors).toEqual([])
    expect(result.cats[0]).toMatchObject({
      catalogNumber: 7,
      color: 'n',
      wcfGroup: 'Adult',
      judges: { 'Sobota 1': 'A' },
    })
  })

  it('imports optional name, birthday and WCF ID columns', () => {
    const result = mapRows(
      table(
        [...headers, 'Name', 'Birthday', 'WCF ID', 'Sobota 1'],
        [
          '1',
          'BLH',
          'a',
          'Female',
          'CACE',
          '1',
          'Adult',
          'Aristo Cats Luna',
          '28-05-2021',
          '406222',
          'B',
        ],
      ),
    )
    expect(result.cats[0]).toMatchObject({
      name: 'Aristo Cats Luna',
      birthday: '2021-05-28',
      wcfId: '406222',
    })
  })

  it('reports missing columns and invalid rows', () => {
    expect(mapRows(table(['No', 'Breed', 'Sobota 1'], ['1', 'BLH', 'A'])).errors).toEqual(
      expect.arrayContaining([{ message: 'Required column "Colour" is missing.' }]),
    )

    const result = mapRows(
      table(
        [...headers, 'Sobota 1'],
        ['1', 'BLH', 'a', 'Female', 'CACE', '1', 'Adult', 'A'],
        ['1', 'BLH', 'a', 'Female', 'invalid', 'x', 'Adult', 'B'],
        ['', '', '', '', '', '', '', ''],
      ),
    )
    expect(result.errors).toEqual([
      { row: 3, message: 'Catalog number 1 is already used in row 2.' },
      { row: 3, message: 'Unknown show class "invalid".' },
      { row: 3, message: '"Kategória" must be a positive whole number, got "x".' },
    ])
  })

  it('ignores unknown columns that do not hold judge codes', () => {
    const result = mapRows(
      table(
        [...headers, 'Sobota 1', 'Poznámka'],
        ['1', 'BLH', 'a', 'Female', 'CACE', '1', 'Adult', 'A', 'late arrival'],
      ),
    )
    expect(result.sessions).toEqual(['Sobota 1'])
    expect(result.warnings).toEqual([
      { message: 'Column "Poznámka" is not recognized and was ignored.' },
    ])
  })

  it('rejects unknown show classes', () => {
    const result = mapRows(
      table(
        [...headers, 'Sobota 1'],
        ['1', 'BLH', 'a', 'Female', 'PH_ADULT', '1', 'Adult', 'A'],
        ['2', 'BLH', 'a', 'Female', 'Out of competition', '1', 'Adult', 'A'],
      ),
    )
    expect(result.cats.map((cat) => cat.showClass)).toEqual(['PH_ADULT'])
    expect(result.errors).toEqual([{ row: 3, message: 'Unknown show class "Out of competition".' }])
  })

  it('reads owners and reports owners without a usable email', () => {
    const result = mapRows(
      table(
        [...headers, 'Owner', 'Owner email', 'Owner phone', 'Sobota 1'],
        ['1', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'Anna', 'Anna@Example.com', '0900', 'A'],
        ['2', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'Bob', '', '0911', 'A'],
        ['3', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'Cyril', 'not-an-email', '', 'A'],
      ),
    )
    expect(result.cats.map((cat) => cat.owner)).toEqual([
      { email: 'anna@example.com', name: 'Anna', phone: '0900' },
      undefined,
    ])
    expect(result.warnings).toContainEqual({
      row: 3,
      message: 'The owner has no email, so the cat was not linked to an owner.',
    })
    expect(result.errors).toEqual([
      { row: 4, message: 'Owner email "not-an-email" is not a valid email address.' },
    ])
  })

  it('maps the judges sheet to judge codes', () => {
    const cats = mapRows(
      table(
        [...headers, 'Sobota 1'],
        ['1', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'A'],
        ['2', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'B'],
      ),
    )
    const result = addJudges(
      cats,
      table(
        ['Kód', 'Meno', 'E-mail', 'Telefón'],
        ['a', 'Anna Judge', 'Anna@example.com', '+421900'],
        ['A', 'Again', 'again@example.com', ''],
        ['C', 'Unused', 'c@example.com', ''],
      ),
    )
    expect(result.judgeContacts).toEqual({
      A: { row: 2, code: 'A', name: 'Anna Judge', email: 'anna@example.com', phone: '+421900' },
      C: { row: 4, code: 'C', name: 'Unused', email: 'c@example.com', phone: undefined },
    })
    expect(result.errors).toEqual([
      { row: 3, message: 'Judges sheet: judge code A is already used in row 2.' },
    ])
    expect(result.warnings).toEqual([
      { message: 'Judge B is not in the judges sheet; choose the judge by hand.' },
      { message: 'Judge C from the judges sheet has no cats assigned.' },
    ])
  })

  it('finds the judges sheet in the workbook', async () => {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load((await readFile(fixture)) as unknown as ArrayBuffer)
    const sheet = workbook.addWorksheet('Judges')
    sheet.addRow(['Code', 'Name', 'Email', 'Phone'])
    sheet.addRow(['A', 'Anna Judge', 'anna@example.com', '0900 123 456'])

    const result = mapWorkbook(
      await readSpreadsheet(new Uint8Array(await workbook.xlsx.writeBuffer())),
    )
    expect(result.cats).toHaveLength(110)
    expect(result.judgeContacts.A).toMatchObject({ name: 'Anna Judge', email: 'anna@example.com' })
  })

  it('reads files with charts written by openpyxl, which the regular exceljs reader rejects', async () => {
    const result = mapWorkbook(
      await readSpreadsheet(await readFile('tests/fixtures/show-import-openpyxl-chart.xlsx')),
    )
    expect(result.errors).toEqual([])
    expect(result.cats.map((cat) => [cat.catalogNumber, cat.judges])).toEqual([
      [1, { 'Sobota 1': 'A' }],
      [2, { 'Sobota 1': 'B' }],
    ])
  })

  it('reads judges written by name in the session columns', () => {
    const result = mapRows(
      table(
        [...headers, 'Sobota 1', 'Nedeľa 1', 'Poznámka'],
        ['1', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'Anna Nováková', 'Peter Kováč', 'late'],
        ['2', 'BLH', 'a', 'Male', 'CAC', '1', 'Adult', 'anna  novakova', 'Peter Kováč', ''],
      ),
    )
    expect(result.errors).toEqual([])
    expect(result.sessions).toEqual(['Sobota 1', 'Nedeľa 1'])
    // The same judge written differently is one judge, shown as first written.
    expect(result.judgeCodes).toEqual(['Anna Nováková', 'Peter Kováč'])
    expect(result.cats[1].judges).toEqual({
      'Sobota 1': 'Anna Nováková',
      'Nedeľa 1': 'Peter Kováč',
    })
    expect(result.warnings).toEqual([
      { message: 'Column "Poznámka" is not recognized and was ignored.' },
    ])
    expect(eventName('Sobota 1', 'Anna Nováková')).toBe('Sobota 1 – Anna Nováková')
    expect(eventName('Sobota 1', 'A')).toBe('Sobota 1 – Judge A')

    // The judges sheet can list them by name too, written in any case.
    const withSheet = addJudges(
      result,
      table(['Code', 'Email'], ['ANNA NOVAKOVA', 'anna@example.com']),
    )
    expect(Object.keys(withSheet.judgeContacts)).toEqual(['Anna Nováková'])
  })

  it('parses CSV with quotes, both delimiters and both encodings', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,"two\nlines",3')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', 'two\nlines', '3'],
    ])
    expect(parseCsv('No;Email\n1;a@b.sk')).toEqual([
      ['No', 'Email'],
      ['1', 'a@b.sk'],
    ])
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x4d, 0xc3, 0xa1]))).toBe('Má')
    // "Šť" in Windows-1250, as saved by Excel on Central European Windows.
    expect(decodeText(new Uint8Array([0x8a, 0x9d]))).toBe('Šť')
  })

  it('adds names and owners from the exhibitor list by catalog number', async () => {
    const cats = mapRows(
      table(
        [...headers, 'Owner email', 'Sobota 1'],
        ['1', 'BLH', 'a', 'Female (Spay)', 'CAC', '1', 'Adult', '', 'A'],
        ['2', 'SFL', 'd 03', 'Male', 'CAC', '1', 'Adult', '', 'A'],
        ['3', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'listed@example.com', 'A'],
        ['5', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', '', 'A'],
      ),
    )
    const csv = [
      '﻿"Owner Name (Last, First)",Cat Name,Microchip,No,Breed,Color,Sex,Age,Phone,Email',
      '"Nováková, Jana",Luna,-,1,BLH,a,Female,"1Y, 2M, 3D",+421 900 123 456,Jana@Example.com',
      '"Nováková, Jana",Max,-,2,SSL,d 03,Male,"2Y",-662455310,jana@example.com',
      '"Other, Owner",Mia,-,3,BLH,a,Female,"2Y",-,other@example.com',
      '"No, Email",Kitty,-,4,BLH,a,Female,"2Y",-,-',
    ].join('\r\n')

    const result = addExhibitors(
      cats,
      await readExhibitorList(new TextEncoder().encode(csv), 'exhibitor-list.csv'),
    )
    const jana = { email: 'jana@example.com', name: 'Jana Nováková', phone: '+421 900 123 456' }
    expect(result.cats.map((cat) => [cat.catalogNumber, cat.name, cat.owner])).toEqual([
      [1, 'Luna', jana],
      [2, 'Max', jana],
      // The exhibitor list comes from the registration system, so its owner wins.
      [3, 'Mia', { email: 'other@example.com', name: 'Owner Other', phone: undefined }],
      [5, undefined, undefined],
    ])
    // Breed, colour and sex come from the exhibitor list too; "Female" for "Female (Spay)" is
    // not a difference, so the neuter status is kept.
    expect(result.cats.map((cat) => [cat.breed, cat.color, cat.sex])).toEqual([
      ['BLH', 'a', 'Female (Spay)'],
      ['SSL', 'd 03', 'Male'],
      ['BLH', 'a', 'Female'],
      ['BLH', 'a', 'Female'],
    ])
    expect(result.errors).toEqual([])
    expect(result.warnings.map((warning) => warning.message)).toEqual([
      'Exhibitor list: cat 2 differs from the cat list; using breed "SSL" (cat list: "SFL").',
      'Exhibitor list: no row for cats 5; they are imported without a name and owner.',
      'Exhibitor list: cats 4 are not in the cat list and were ignored.',
      'Exhibitor list: cats 4 have no owner email, so they get no owner.',
      expect.stringContaining('1 phone numbers look damaged (e.g. "-662455310")'),
    ])
  })

  it('merges several exhibitor lists, e.g. one per show day', () => {
    const cats = mapRows(
      table(
        [...headers, 'Sobota 1'],
        ['1', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'A'],
        ['2', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'A'],
        ['3', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'A'],
      ),
    )
    const list = (...rows: string[][]) => table(['No', 'Cat Name', 'Email'], ...rows)
    const result = addExhibitors(cats, [
      list(['1', 'Luna', 'anna@example.com'], ['2', 'Max', '-']),
      list(
        ['1', 'Luna', 'other@example.com'],
        ['2', 'Max', 'bob@example.com'],
        ['3', 'Mia', 'c@example.com'],
      ),
    ])
    expect(result.cats.map((cat) => [cat.name, cat.owner?.email])).toEqual([
      ['Luna', 'anna@example.com'],
      // The second day's list fills in what the first one is missing.
      ['Max', 'bob@example.com'],
      ['Mia', 'c@example.com'],
    ])
    expect(result.warnings).toEqual([
      {
        row: 2,
        message:
          'Exhibitor list 2: cat 1 has owner other@example.com, but anna@example.com in an earlier list; the earlier one is used.',
      },
    ])
  })

  it("suggests session dates from the show's start and end date", () => {
    const sessions = ['Piatok', 'Sobota 1', 'Nedeľa 2', 'Extra']
    expect(suggestSessionDates(sessions, '2024-12-28T12:00:00.000Z', '2024-12-29')).toEqual({
      'Sobota 1': '2024-12-28',
      'Nedeľa 2': '2024-12-29',
    })
    // A day that occurs twice during the show is left for the admin.
    expect(suggestSessionDates(['Sobota 1'], '2024-12-28', '2025-01-04')).toEqual({})
    expect(suggestSessionDates(sessions, null, '2024-12-29')).toEqual({})
  })

  it('reads stewards from the judges sheet', () => {
    const result = addJudges(
      mapRows(
        table([...headers, 'Sobota 1'], ['1', 'BLH', 'a', 'Female', 'CAC', '1', 'Adult', 'A']),
      ),
      table(
        ['Code', 'Email', 'Steward name', 'Steward email', 'Steward phone'],
        ['A', 'a@example.com', 'Steve', 'Steve@Example.com', '0900'],
      ),
    )
    expect(result.judgeContacts.A.steward).toEqual({
      email: 'steve@example.com',
      name: 'Steve',
      phone: '0900',
    })
  })

  it('fills in the dates of sessions named after a day', () => {
    const sessions = ['Sobota 1', 'Sobota 2', 'Nedeľa 1', 'Extra']
    expect(
      fillSessionDates(
        sessions,
        { 'Sobota 1': '2024-12-28', 'Sobota 2': '2024-12-01' },
        'Sobota 1',
      ),
    ).toEqual({ 'Sobota 1': '2024-12-28', 'Sobota 2': '2024-12-01', 'Nedeľa 1': '2024-12-29' })
    // A date on another weekday than the session's name fills in nothing.
    expect(fillSessionDates(sessions, { 'Sobota 1': '2024-12-27' }, 'Sobota 1')).toEqual({
      'Sobota 1': '2024-12-27',
    })
  })
})

describe('Show import into the database', () => {
  let payload: Payload
  let databaseDir: string
  let data: ShowImportData
  let show: Show
  let judges: User[]
  let options: ShowImportOptions

  const countShowData = async () => {
    const events = await payload.find({
      collection: 'events',
      where: { show: { equals: show.id } },
      limit: 0,
      depth: 0,
    })
    const entries = await payload.count({
      collection: 'cat-event-entries',
      where: { event: { in: events.docs.map((event) => event.id) } },
    })
    const cats = await payload.count({ collection: 'cats' })
    return { events: events.totalDocs, entries: entries.totalDocs, cats: cats.totalDocs }
  }

  beforeAll(async () => {
    databaseDir = await mkdtemp(path.join(tmpdir(), 'bestcat-import-'))
    const payloadConfig = await config
    payload = await getPayload({
      key: databaseDir,
      disableOnInit: true,
      config: {
        ...payloadConfig,
        secret: 'import-test-secret',
        db: {
          ...payloadConfig.db,
          init: (args) => ({
            ...payloadConfig.db.init(args),
            clientConfig: { url: `file:${path.join(databaseDir, 'payload.db')}` },
          }),
        },
      },
    })

    judges = []
    for (const code of ['A', 'B', 'C', 'D']) {
      judges.push(
        await payload.create({
          collection: 'users',
          data: { email: `judge-${code}@example.com`, password: 'test-password', name: code },
        }),
      )
    }
    show = await payload.create({
      collection: 'shows',
      data: {
        chief_steward: judges[0].id,
        organization: 'Terra Felis Slovakia',
        show_name: 'Jubilee Show',
        city: 'Hrnčiarovce nad Parnou',
        country: 'Slovakia',
        license_number: 'L#244205',
        start_date: '2024-12-28',
        end_date: '2024-12-29',
        is_active: false,
      },
    })

    data = mapWorkbook(await readSpreadsheet(await readFile(fixture)))
    options = {
      judges: Object.fromEntries(judges.map((judge, index) => ['ABCD'[index], judge.id])),
      stewards: { A: judges[1].id },
      sessionDates: {
        'Sobota 1': '2024-12-28',
        'Sobota 2': '2024-12-28',
        'Nedeľa 1': '2024-12-29',
        'Nedeľa 2': '2024-12-29',
      },
    }
  })

  afterAll(async () => {
    await payload?.destroy()
    if (databaseDir) await rm(databaseDir, { recursive: true, force: true })
  })

  it('refuses to import without a judge for every code and a date for every session', async () => {
    const error = await importShow(payload, {
      show,
      data,
      options: { ...options, judges: { A: judges[0].id }, sessionDates: {} },
    }).catch((error) => error)

    expect(error).toBeInstanceOf(ShowImportError)
    expect(error.problems).toEqual(
      expect.arrayContaining(['Choose a judge for code B.', 'Choose a date for "Sobota 1".']),
    )
    expect(await countShowData()).toEqual({ events: 0, entries: 0, cats: 0 })
  })

  it('does not replace a show whose judging has started', async () => {
    const cat = await payload.create({
      collection: 'cats',
      data: { catalog_number: 1, breed: 'BLH', color: 'n', sex: 'Female' },
    })
    const event = await payload.create({
      collection: 'events',
      data: {
        name: 'Judging session',
        show: show.id,
        judge: judges[0].id,
        event_type: 'table',
        event_date: '2024-12-28',
        status: 'ongoing',
      },
    })
    await payload.create({
      collection: 'cat-event-entries',
      data: { cat: cat.id, event: event.id, queue_number: 1, cat_status: 'called' },
    })

    await expect(importShow(payload, { show, data, options })).rejects.toMatchObject({
      problems: [expect.stringContaining('Judging of this show has already started')],
    })
    expect(await countShowData()).toEqual({ events: 1, entries: 1, cats: 1 })
  })

  it('previews the file through the endpoint for administrators only', async () => {
    const admin = await payload.create({
      collection: 'admins',
      data: { email: 'admin@example.com', password: 'test-password' },
      req: await createLocalReq({}, payload),
    })
    const login = (collection: 'admins' | 'users', email: string) =>
      payload.login({ collection, data: { email, password: 'test-password' } })

    const post = async (
      token: string,
      {
        requestBody = { mode: 'preview' },
        exhibitors = [],
      }: { requestBody?: object; exhibitors?: string[] } = {},
    ) => {
      const body = new FormData()
      body.append(
        'file',
        new Blob([await readFile(fixture)], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        'show.xlsx',
      )
      for (const [index, list] of exhibitors.entries()) {
        body.append('exhibitors', new Blob([list], { type: 'text/csv' }), `day-${index + 1}.csv`)
      }
      body.append('_payload', JSON.stringify(requestBody))
      return handleEndpoints({
        config: payload.config,
        payloadInstanceCacheKey: databaseDir,
        request: new Request(`http://localhost:3000/api/shows/${show.id}/import`, {
          method: 'POST',
          headers: { Authorization: `JWT ${token}` },
          body,
        }),
      })
    }

    const { token: adminToken } = await login('admins', admin.email)
    const response = await post(adminToken!)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      cats: 110,
      sessions,
      judgeCodes: ['A', 'B', 'C', 'D'],
      counts: { 'Sobota 1': { A: 29, B: 28, C: 28, D: 25 } },
      owners: { cats: 0, people: 0, existing: 0, new: [] },
      // Taken from the show's start and end date (28–29 Dec 2024, Saturday and Sunday).
      suggestedDates: {
        'Sobota 1': '2024-12-28',
        'Sobota 2': '2024-12-28',
        'Nedeľa 1': '2024-12-29',
        'Nedeľa 2': '2024-12-29',
      },
      errors: [],
      existingEvents: 1,
    })

    // With the exhibitor list, cats get names and owners by catalog number.
    const withExhibitors = await post(adminToken!, {
      exhibitors: [
        [
          'No,Cat Name,"Owner Name (Last, First)",Email,Phone',
          '1,Luna,"Nováková, Jana",jana@example.com,0900 123 456',
          '2,Bella,"Nováková, Jana",jana@example.com,0900 123 456',
        ].join('\n'),
        ['No,Cat Name,Email,Phone', `4,Mia,${judges[0].email},+421-905123456`].join('\n'),
      ],
    })
    expect(withExhibitors.status).toBe(200)
    expect(await withExhibitors.json()).toMatchObject({
      owners: {
        cats: 3,
        people: 2,
        existing: 1,
        new: [{ email: 'jana@example.com', name: 'Jana Nováková', phone: '0900 123 456' }],
      },
      errors: [],
    })

    const invalid = await post(adminToken!, {
      requestBody: {
        mode: 'import',
        options: { judges: { A: '1' }, sessionDates: { 'Sobota 1': '2024-12-28' } },
      },
    })
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toEqual({
      errors: [{ message: 'Import options are missing or invalid.' }],
    })

    const { token: userToken } = await login('users', judges[0].email)
    expect((await post(userToken!)).status).toBe(403)
  })

  it('assigns judges from the judges sheet and links owners, creating missing users', async () => {
    const newShow = await payload.create({
      collection: 'shows',
      data: {
        chief_steward: judges[0].id,
        organization: 'WCF',
        show_name: 'Show with contacts',
        city: 'Bratislava',
        country: 'Slovakia',
        license_number: 'L#1',
        start_date: '2024-12-28',
        end_date: '2024-12-29',
        is_active: false,
      },
    })
    const owner = await payload.create({
      collection: 'users',
      data: { email: 'owner@example.com', password: 'test-password', name: 'Existing owner' },
    })

    const imported = addJudges(
      mapRows(
        table(
          [...headers, 'Owner', 'Owner email', 'Owner phone', 'Sobota 1', 'Sobota 2', 'Nedeľa 1'],
          [
            '1',
            'BLH',
            'a',
            'Female',
            'CAC',
            '1',
            'Adult',
            'X',
            'owner@example.com',
            '0900',
            'A',
            'B',
            'A',
          ],
          [
            '2',
            'BLH',
            'a',
            'Male',
            'CAC',
            '1',
            'Adult',
            'New',
            'new@example.com',
            '0911',
            'B',
            'A',
            'B',
          ],
        ),
      ),
      table(
        ['Code', 'Name', 'Email', 'Steward', 'Steward email'],
        ['A', 'Judge A', judges[0].email, 'New Steward', 'new-steward@example.com'],
        ['B', 'Brand new judge', 'new-judge@example.com', '', ''],
      ),
    )
    expect(imported.errors).toEqual([])

    const sendEmail = vi.spyOn(payload.email, 'sendEmail')
    const result = await importShow(payload, {
      show: newShow,
      data: imported,
      options: {
        judges: { A: judgeFromFile, B: judgeFromFile },
        stewards: { A: judgeFromFile, B: null },
        sessionDates: {
          'Sobota 1': '2024-12-28',
          'Sobota 2': '2024-12-28',
          'Nedeľa 1': '2024-12-29',
        },
      },
    })
    expect(result).toMatchObject({
      cats: 2,
      events: 6,
      entries: 6,
      createdUsers: 3,
      invitedUsers: 3,
      catsWithOwner: 2,
    })

    // Only the new users are emailed a link to set their password.
    const recipients = sendEmail.mock.calls.map(([message]) => message.to)
    sendEmail.mockRestore()
    expect(recipients.sort()).toEqual([
      'new-judge@example.com',
      'new-steward@example.com',
      'new@example.com',
    ])

    const { docs: events } = await payload.find({
      collection: 'events',
      where: { show: { equals: newShow.id } },
      sort: 'id',
      depth: 1,
      limit: 0,
    })
    const summary = events.map((event) => [
      event.name,
      typeof event.judge === 'object' ? event.judge.email : event.judge,
      typeof event.steward === 'object' ? event.steward?.email : event.steward,
    ])
    expect(summary).toEqual([
      ['Sobota 1 – Judge A', judges[0].email, 'new-steward@example.com'],
      ['Sobota 1 – Judge B', 'new-judge@example.com', undefined],
      ['Sobota 2 – Judge A', judges[0].email, 'new-steward@example.com'],
      ['Sobota 2 – Judge B', 'new-judge@example.com', undefined],
      ['Nedeľa 1 – Judge A', judges[0].email, 'new-steward@example.com'],
      ['Nedeľa 1 – Judge B', 'new-judge@example.com', undefined],
    ])

    const { docs: cats } = await payload.find({
      collection: 'cats',
      where: { catalog_number: { in: [1, 2] }, owner: { exists: true } },
      sort: 'catalog_number',
      depth: 1,
    })
    expect(cats.map((cat) => typeof cat.owner === 'object' && cat.owner?.email)).toEqual([
      'owner@example.com',
      'new@example.com',
    ])
    // The existing owner keeps their name and gets the missing phone number for SMS calls.
    expect(await payload.findByID({ collection: 'users', id: owner.id })).toMatchObject({
      name: 'Existing owner',
      phone_number: '0900',
    })
  })
})
