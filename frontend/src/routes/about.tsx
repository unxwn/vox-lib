import { Link } from 'react-router'
import { aboutMeta } from '../catalogue/meta'
import { SITE_NAME } from '../brand'
import '../styles/catalogue.css'

export function meta() {
  return aboutMeta()
}

/**
 * What the project is, at more length than the front door gives it. Linked from
 * the banner and from the footer, so it is reachable from every page.
 *
 * **Every paragraph here is marked as an example, and that marking is the
 * point.** The copy was invented — who runs the library, that it is staffed by
 * volunteers, what it will cost — and none of that is mine to assert. Prefixed
 * with "До прикладу:" it shows the shape and length each section wants without
 * claiming to be true, so whoever knows the answers replaces the sentence and
 * deletes the prefix.
 */
export default function AboutRoute() {
  return (
    <div className="catalogue about">
      <h1 className="catalogue__heading">Про проєкт</h1>

      <section className="about__section">
        <h2>Що це</h2>
        <p className="about__example">
          <span className="about__example-mark">До прикладу:</span> {SITE_NAME} — бібліотека
          українських аудіокниг. Ми забезпечуємо вас цікавими книгами, які можна слухати вільно, і
          зручно з будь-якого місця та будь-якого пристрою.
        </p>
      </section>

      <section className="about__section">
        <h2>Для кого це</h2>
        <p className="about__example">
          <span className="about__example-mark">До прикладу:</span> насамперед для тих, кому читання
          є неможливим або незручним — для людей з порушеннями зору або будь-якими іншими
          інвалідностями. Сайт зроблено так, щоб ним було зручно користуватися з клавіатури та з
          програмою екранного доступу на будь-якому з ваших пристроїв.
        </p>
      </section>

      <section className="about__section">
        <h2>Хто це веде</h2>
        <p className="about__example">
          <span className="about__example-mark">До прикладу:</span> волонтерський проєкт. Бібліотека
          безкоштовна: плати за доступ і реклами немає та не буде.
        </p>
      </section>

      <section className="about__section">
        <h2>Що далі</h2>
        <p className="about__example">
          <span className="about__example-mark">До прикладу:</span> зараз у каталозі кілька книжок,
          і для зареєстрованих слухачів уже працює прослуховування зі збереженням місця зупинки на
          всіх пристроях. Згодом буде більше книжок і пошук за жанрами.
        </p>
      </section>

      <p className="landing__actions">
        <Link className="landing__cta" to="/books">
          Переглянути каталог аудіокниг
        </Link>
      </p>
    </div>
  )
}
