import pg from 'pg'

/**
 * Books for the library's removal specs (023): published, with one recorded chapter each, so each
 * can be saved and can hold a listening position. The real catalogue has four books and one
 * recording, which is too few for a list of five and for several started books at once.
 *
 * Every title begins with Я, so while they exist they cannot push a real book off a page of a spec
 * running in parallel, and every slug holds `-fixture-`, which the prerender checks ignore. A spec
 * seeds its own set under its own tag and deletes it again, which takes saves and positions with
 * it (both cascade from the book), so the shared account is left as it was found.
 */

const connectionString =
  process.env.VOXLIB_DB_CONNECTION_URL ?? 'postgresql://voxlib:voxlib@localhost:5432/voxlib'

export type RemovableBook = { slug: string; title: string }

async function withDatabase<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString })
  await client.connect()

  try {
    return await work(client)
  } finally {
    await client.end()
  }
}

/** A tag of this run's own, so two specs in parallel never meet each other's books. */
export function freshTag(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

const LETTERS = 'АБВГДЕЖЗ'

/** `count` books named «Я Прибирання А», «… Б» and so on, in that order. */
export async function seedRemovableBooks(tag: string, count: number): Promise<RemovableBook[]> {
  return withDatabase(async (client) => {
    const books: RemovableBook[] = []

    for (let index = 0; index < count; index += 1) {
      const slug = `removal-fixture-${tag}-${index + 1}`
      const title = `Я Прибирання ${LETTERS[index]}`
      const inserted = await client.query(
        `INSERT INTO books
           (id, slug, title, description, language, publication_state, added_to_catalogue_at)
         VALUES (gen_random_uuid(), $1, $2, 'Книжка для перевірки прибирання.', 'uk', 'Published', now())
         RETURNING id`,
        [slug, title],
      )

      await client.query(
        `INSERT INTO chapters (id, book_id, title, position, running_time, recording_key)
         VALUES (gen_random_uuid(), $1, 'Повний запис', 1, interval '1 hour', $2)`,
        [inserted.rows[0].id, `recordings/${slug}/01.mp3`],
      )

      books.push({ slug, title })
    }

    return books
  })
}

export async function clearRemovableBooks(tag: string): Promise<void> {
  await withDatabase(async (client) => {
    await client.query(`DELETE FROM books WHERE slug LIKE $1`, [`removal-fixture-${tag}-%`])
  })
}
