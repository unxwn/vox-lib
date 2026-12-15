/**
 * The browser specs seed books and authors into the shared database for a moment
 * (`tests/a11y/*-fixture.ts`), and every one of them has "-fixture-" in its slug.
 * The build never saw them, so a spec that compares the build with the API reads
 * the API through this, or a parallel run fails whenever the two overlap.
 */
export function withoutFixtures<T extends { slug: string }>(items: T[]): T[] {
  return items.filter((item) => !item.slug.includes('-fixture-'))
}
