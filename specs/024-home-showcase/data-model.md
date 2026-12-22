# Data Model: Home Page as a Showcase

## 1. The catalogue source

`backend/src/VoxLib.Dal/Seed/books.json`, one new optional property per book:

| Property           | Type             | Meaning                                                            |
| ------------------ | ---------------- | ------------------------------------------------------------------ |
| `recommendedPlace` | integer or absent | The book's place on «Радимо послухати», 1 first. Absent or `null`: not recommended. |

`content.md` records the same fact for a person reading it, as a line under the book's other
details:

```text
Книга: Стратегія і тактика лідерства
    Автор: Джоко Віллінк
    Радимо: 1
```

`SeedBook` (in `CatalogueSource.cs`) gains `int? RecommendedPlace = null` as its last positional
parameter.

### Validation (added to `CatalogueSync.Validate`, which collects every problem and writes nothing)

| Rule                                    | Message (exact)                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| A place is 1 or more                    | `The book '{slug}' has the recommended place {n}; a place is a whole number from 1.`     |
| No two books share a place              | `The books '{a}' and '{b}' share the recommended place {n}.` (slugs in source order)     |

A non-integer value (`1.5`, `"1"`) fails deserialisation of the file, as any malformed property
already does. A place on a `Draft` book is allowed and has no visible effect (FR-004), so a book can
be marked before it is published. Gaps (1, 2, 5) are allowed: the shelf orders by place and shows
no numbers.

## 2. Persistence

Table `books`, one new column:

| Column              | Type      | Null | Mapped as                    |
| ------------------- | --------- | ---- | ---------------------------- |
| `recommended_place` | `integer` | yes  | `BookDao.RecommendedPlace`   |

No index and no constraint (research R2, R3). Migration `AddRecommendedPlace`, additive.

`CatalogueSync`:

- `NewBook` sets `RecommendedPlace = seed.RecommendedPlace`;
- `Update` sets it the same way, so removing the mark clears the column;
- `Differs` compares it, so a change to the mark alone is written and counted as an update.

A book the source drops is withdrawn to `Draft` as before and keeps its `recommended_place`; nothing
shows it while it is a draft, and when it returns the source's value is written again. Validation
reads only the source, so a withdrawn book's old place never blocks a release.

`added_to_catalogue_at` (existing) is the addition time. Set once by `NewBook`, never by `Update`.

## 3. Domain

No change to `Book`: the place is an ordering input of one read, not a fact a page shows.

`IBookRepository` gains:

```text
ListRecommendedAsync(int limit, CancellationToken) -> IReadOnlyList<Book>
    published, recommended_place not null, ordered by recommended_place then slug, at most limit
ListNewestAsync(int limit, IReadOnlyCollection<Guid> excluding, CancellationToken) -> IReadOnlyList<Book>
    published, id not in excluding, ordered by added_to_catalogue_at desc, title, slug, at most limit
```

Both load credits with their authors and chapters, as `ReadPageAsync` does. A `limit` of 0 or less
returns an empty list without a query.

`IShowcase` (new, `.Model/Book/IShowcase.cs`):

```text
ReadAsync(CancellationToken) -> ShowcaseShelves
```

`ShowcaseShelves` (new, `.Model/Book/ShowcaseShelves.cs`): `record (IReadOnlyList<Book> Recommended,
IReadOnlyList<Book> NewArrivals)`.

`Showcase` (new, `.Orchestrator/Book/Showcase.cs`): `RecommendedLimit = 8`, `NewArrivalsLimit = 4`;
reads the recommended shelf, then the newest excluding its ids.

## 4. The shelves (derived, never stored)

| Shelf                  | Holds                                                             | Order                                   | At most |
| ---------------------- | ----------------------------------------------------------------- | --------------------------------------- | ------- |
| «Радимо послухати»     | published books with a place                                      | place, then slug                        | 8       |
| «Нові надходження»     | published books not on the shelf above                           | newest addition, then title, then slug  | 4       |

With today's source (research R10): «Радимо послухати» = Стратегія і тактика лідерства, Щоденник
сотника Устима; «Нові надходження» = Євген Коновалець. Ода вождизму, Людина на перехресті.

State on the page: a shelf with no books is not drawn (FR-009). Both empty: the page is as before
this feature. The shelves are the same for every visitor and change only with a release.
