import { Link } from 'react-router'
import { landingMeta } from '../catalogue/meta'
import { SITE_NAME } from '../brand'
import { landingShelves } from '../catalogue/landingShelves'
import { loadShowcase, type ShowcaseState } from '../catalogue/showcase'
import { Shelf } from '../components/Shelf'
import { HomeContinue } from '../library/HomeContinue'
import '../styles/catalogue.css'

/**
 * A `loader`, not a `clientLoader`, so both shelves are in the prerendered
 * document (024 R6).
 */
export async function loader() {
  return loadShowcase()
}

export function meta() {
  return landingMeta()
}

/**
 * The front door.
 *
 * Until now the root address was the catalogue, so the site opened on a list of
 * books and never said what it was or who it was for (FR-025).
 *
 * The claims below — who it is for, what it costs, why an account is needed —
 * were invented, so each is marked "До прикладу:" rather than presented as
 * fact. The marking shows the shape and length the section wants without
 * asserting anything; whoever knows the answers replaces the sentence and drops
 * the prefix.
 *
 * Since 024 it is also a showcase: «Радимо послухати», the books the owner
 * marked, and «Нові надходження», the newest ones, both read at build time and
 * the same for every visitor. «Продовжити слухати» stays last, so its late
 * arrival moves nothing above it (024 FR-014).
 */
export default function LandingRoute({ loaderData }: { loaderData: ShowcaseState }) {
  return (
    <div className="catalogue landing">
      <h1 className="catalogue__heading">Аудіокниги українською</h1>

      <p className="landing__lead">
        <span className="about__example-mark">Приклад тексту:</span> {SITE_NAME} — бібліотека
        українських аудіокниг для своїх.
      </p>

      <p className="about__example">
        <span className="about__example-mark">До прикладу:</span> насамперед для тих, кому читання є
        неможливим або незручним — для людей з порушеннями зору або будь-якими іншими
        інвалідностями. Сайт зроблено так, щоб ним було зручно користуватися з клавіатури та з
        програмою екранного доступу на будь-якому з ваших пристроїв.
      </p>

      <p className="landing__actions">
        <Link className="landing__cta" to="/books">
          Переглянути каталог
        </Link>
        <Link className="landing__cta landing__cta--secondary" to="/about">
          Про проєкт
        </Link>
      </p>

      {loaderData.status === 'ok'
        ? landingShelves(loaderData.showcase).map((shelf) => <Shelf key={shelf.title} {...shelf} />)
        : null}

      {/* Nothing for a visitor and nothing in the prerendered document (008 FR-024). */}
      <HomeContinue />
    </div>
  )
}
