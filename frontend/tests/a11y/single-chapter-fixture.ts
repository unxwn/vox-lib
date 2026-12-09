import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

/**
 * A recorded book with exactly one chapter, which the catalogue cannot supply:
 * only one real book has recordings, and `ix_chapters_recording_key` is unique,
 * so a second book cannot reuse one of its eight keys.
 *
 * Its one chapter gets a fresh `recordings/<uuid>.mp3` key, and the object is
 * put there by copying the bytes of the shortest generated stand-in («Вступ»),
 * through the SeaweedFS filer's own HTTP interface, which needs no S3 signing.
 * Teardown deletes the rows and the object. Development storage only, like
 * every other fixture in this folder.
 *
 * The title begins with Я, so while it exists it cannot push a real book off
 * the first page of a spec running in parallel. Each call seeds its own book,
 * so two spec files using it never share one. It is still a published book
 * while it exists, and the prerender specs compare the API with the build, so
 * a caller seeds it for the one test that needs it and clears it straight
 * after.
 */

const FILER = process.env.VOXLIB_FILER_ORIGIN ?? 'http://localhost:8888'
const BUCKET = 'vox-lib-audio'
const PREFIX = 'single-chapter-fixture-'

const connectionString =
  process.env.VOXLIB_DB_CONNECTION_URL ?? 'postgresql://voxlib:voxlib@localhost:5432/voxlib'

const repository = fileURLToPath(new URL('../../../', import.meta.url))

export type SingleChapterBook = {
  slug: string
  title: string
  chapterTitle: string
  recordingKey: string
}

async function withDatabase<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString })
  await client.connect()

  try {
    return await work(client)
  } finally {
    await client.end()
  }
}

/** The key books.json gives «Вступ», the shortest generated stand-in. */
async function shortestStandIn(): Promise<string> {
  const books = JSON.parse(
    await readFile(`${repository}backend/src/VoxLib.Dal/Seed/books.json`, 'utf8'),
  ) as { chapters: { title: string; recordingKey?: string }[] }[]

  const key = books
    .flatMap((book) => book.chapters)
    .find((chapter) => chapter.title === 'Вступ' && chapter.recordingKey)?.recordingKey

  if (key === undefined) {
    throw new Error('books.json names no recorded «Вступ» to copy.')
  }

  return key
}

/**
 * `recorded: false` seeds the same book with its chapter's recording withdrawn
 * (`recording_key` null): a book with no way to listen, which the catalogue
 * cannot supply either. Nothing is put in storage for it.
 */
export async function seedSingleChapterBook({
  recorded = true,
}: { recorded?: boolean } = {}): Promise<SingleChapterBook> {
  const suffix = randomUUID().slice(0, 8)
  const book: SingleChapterBook = {
    slug: `${PREFIX}${suffix}`,
    title: `Я одна глава ${suffix}`,
    chapterTitle: 'Єдиний розділ',
    recordingKey: `recordings/${randomUUID()}.mp3`,
  }

  if (recorded) {
    const bytes = await readFile(`${repository}.dev-recordings/${await shortestStandIn()}`)
    const stored = await fetch(`${FILER}/buckets/${BUCKET}/${book.recordingKey}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'audio/mpeg' },
      body: bytes,
    })

    if (!stored.ok) {
      throw new Error(`The filer refused the stand-in recording: ${stored.status}.`)
    }
  }

  await withDatabase(async (client) => {
    const author = await client.query(
      `INSERT INTO authors (id, name, slug, sort_name)
       VALUES (gen_random_uuid(), 'Авторка Однієї Глави', $1, 'Глави, Авторка Однієї')
       RETURNING id`,
      [`${book.slug}-author`],
    )

    const inserted = await client.query(
      // The real book's cover stem, so it carries a cover: the placeholder's
      // hatching is a background-image, and axe reports contrast beside it as
      // incomplete on any page a parallel spec checks while this exists.
      `INSERT INTO books
         (id, slug, title, description, cover_key, language, publication_state,
          added_to_catalogue_at)
       VALUES (gen_random_uuid(), $1, $2, 'Книжка з одного розділу.',
               'stratehiia-i-taktyka-liderstva', 'uk', 'Published', now())
       RETURNING id`,
      [book.slug, book.title],
    )

    const bookId = inserted.rows[0].id

    await client.query(
      `INSERT INTO book_authors (book_id, author_id, role) VALUES ($1, $2, 'Author')`,
      [bookId, author.rows[0].id],
    )

    await client.query(
      `INSERT INTO chapters (id, book_id, title, position, running_time, recording_key)
       VALUES (gen_random_uuid(), $1, $2, 1, interval '27 minutes 40 seconds', $3)`,
      [bookId, book.chapterTitle, recorded ? book.recordingKey : null],
    )
  })

  return book
}

export async function clearSingleChapterBook(book: SingleChapterBook): Promise<void> {
  await withDatabase(async (client) => {
    await client.query(`DELETE FROM books WHERE slug = $1`, [book.slug])
    await client.query(`DELETE FROM authors WHERE slug = $1`, [`${book.slug}-author`])
  })

  await fetch(`${FILER}/buckets/${BUCKET}/${book.recordingKey}`, { method: 'DELETE' })
}
