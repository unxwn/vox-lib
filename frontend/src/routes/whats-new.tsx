import { RELEASES, releaseDateInWords } from '../changelog/releases'
import { whatsNewMeta } from '../catalogue/meta'
import '../styles/catalogue.css'

export function meta() {
  return whatsNewMeta()
}

/**
 * What has changed on the site for listeners, newest first (025). The content is
 * `RELEASES`, compiled into the build, so there is no loader and the page is
 * complete in the prerendered document.
 */
export default function WhatsNewRoute() {
  return (
    <div className="catalogue whats-new">
      <h1 className="catalogue__heading">Що нового</h1>
      <p className="whats-new__lead">
        Що змінилося на сайті для слухачів, від найновішого. Версію, яку ви бачите, показано внизу
        кожної сторінки.
      </p>

      {RELEASES.map((release) => (
        <section key={release.version} className="whats-new__release">
          <h2>Версія {release.version}</h2>
          <p className="whats-new__date">
            <time dateTime={release.date}>{releaseDateInWords(release.date)}</time>
          </p>
          <ul className="whats-new__changes">
            {release.changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
