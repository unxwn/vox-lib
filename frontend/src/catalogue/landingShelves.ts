import type { BookSummary, Showcase } from '../api/catalogue.ts'

/** One shelf of the home page as it is drawn. */
export type LandingShelf = {
  title: string
  books: readonly BookSummary[]
  /** The way to the whole catalogue, carried by the last shelf shown. */
  withCatalogueLink: boolean
}

/**
 * Which shelves the home page shows and which one carries «Увесь каталог».
 *
 * A shelf with no books is absent entirely (024 FR-009), and the link goes on
 * the last shelf that is shown: the second when it is, the first when it is the
 * only one, nowhere when neither is (FR-011). Pure so a unit test can prove
 * the cases no browser test can, since a built page's shelves cannot be emptied.
 */
export function landingShelves(showcase: Showcase): LandingShelf[] {
  const shelves = [
    { title: 'Радимо послухати', books: showcase.recommended },
    { title: 'Нові надходження', books: showcase.newArrivals },
  ].filter((shelf) => shelf.books.length > 0)

  return shelves.map((shelf, index) => ({
    ...shelf,
    withCatalogueLink: index === shelves.length - 1,
  }))
}
