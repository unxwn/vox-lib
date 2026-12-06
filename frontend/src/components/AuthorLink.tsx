import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { AuthorReference } from '../api/catalogue'

/**
 * A credited name, as a link to the person.
 *
 * The one place a name becomes a link (FR-033). Before this a book's authors
 * were plain text, so the obvious question a catalogue invites — what else did
 * they do? — had no answer anywhere on the site.
 *
 * An author carries no label and a compiler does, which is a deliberate
 * asymmetry rather than an oversight. A name beside a book is read as its
 * author unless something says otherwise, so labelling that adds noise to every
 * book on the site; leaving a compiler unlabelled, on the other hand, states
 * something untrue about who wrote it (FR-066).
 */
export function AuthorLink({ author, lang }: { author: AuthorReference; lang?: string }) {
  return (
    <span className="author-link">
      <Link to={`/authors/${author.slug}`} lang={lang}>
        {author.name}
      </Link>
      <CreditRole author={author} />
    </span>
  )
}

/**
 * A credited name as plain text, for a book card (006 FR-005). The card is one
 * link to the book, so a name inside it cannot be a second one; the compiler's
 * label stays, for the same reason it is on the link.
 */
export function AuthorName({ author }: { author: AuthorReference }) {
  return (
    <span className="author-link">
      {author.name}
      <CreditRole author={author} />
    </span>
  )
}

function CreditRole({ author }: { author: AuthorReference }) {
  return author.role === 'compiler' ? <span className="author-link__role"> (упорядник)</span> : null
}

/**
 * Several credits, separated for reading rather than by a bare comma in text.
 * Shared by the linked and the plain form, so a card and a book page can never
 * list the same people differently.
 */
function joinCredits(
  authors: readonly AuthorReference[],
  render: (author: AuthorReference) => ReactNode,
) {
  return authors.map((author, index) => (
    <span key={author.slug}>
      {index > 0 && ', '}
      {render(author)}
    </span>
  ))
}

/**
 * Several credits, each a link to the person.
 *
 * `lang` is the book's language, and it goes on the names only: the role label
 * and the separators are the site's own words and stay Ukrainian.
 */
export function AuthorLinks({
  authors,
  lang,
}: {
  authors: readonly AuthorReference[]
  lang?: string
}) {
  return (
    <>
      {joinCredits(authors, (author) => (
        <AuthorLink author={author} lang={lang} />
      ))}
    </>
  )
}

/** Several credits as plain text, for a book card. */
export function AuthorNames({ authors }: { authors: readonly AuthorReference[] }) {
  return (
    <>
      {joinCredits(authors, (author) => (
        <AuthorName author={author} />
      ))}
    </>
  )
}
