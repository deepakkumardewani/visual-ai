# Library browse, deep links and redirect

# evidence: src/router/index.ts and src/utils/dashboardRoutes.ts (libraryRedirectLocation), src/components/Library/LibraryPage.vue (tab/q/sort in the URL), LibraryPageHeader.vue, LibraryTabs.vue, LibrarySearch.vue, SortMenu.vue, LibraryView.vue (total, states), src/composables/useLibraryFilters.ts (parseLibraryQuery, sorts)

# harness: every list, profile, flags and collections read is stubbed, so counts and order are exact; every test installs the media generation stub, keeps paidCallGuard on and asserts no paid POST.

## @critical /assets and /assets?x=1#h redirect to /library with query and hash

- Given a signed-in user with saved items
- When they open `/assets`, then `/assets?x=1#h`
- Then they land on `/library`, then `/library?x=1#h`, and the Library lists their items

## @critical /library?tab=songs&q=lofi&sort=title restores all three

- Given songs and a music track, some matching "lofi"
- When the user opens the deep link, then reloads
- Then the Songs tab is selected, the search holds "lofi", the sort is Title A-Z and only the matching songs show in title order

## @critical /library?tab=bogus shows All with no console error

- Given a signed-in user with saved items
- When they open `/library?tab=bogus`
- Then All is selected, every item is listed and no console error is logged

## @high tab arrow-key navigation and ARIA

- Given the Library with the All tab focused
- When the user presses ArrowRight, ArrowLeft (wrapping), End and Home
- Then focus and selection move together, one tab is tabbable and each tab controls the labelled tabpanel

## @high a deep-linked Speech tab is in view at 375 without scrolling the page

- Given a phone-width Library with every type tab
- When the user opens `/library?tab=speech`
- Then the selected Speech tab is fully visible in the tab strip and the page stays at the top

## @high search narrows and each sort reorders

- Given four music tracks on the Music tab
- When the user searches, clears, and picks each sort
- Then the list narrows and restores, and Newest, Oldest, Title A-Z, Longest and Favorites first each give their own order
- And the sort list opens on the current sort with a tick, works by keyboard alone, closes on Esc, and returns focus to the sort button

## @high empty Songs tab shows no count and header total equals the sum of tab counts at 1440 and 375

- Given images, videos, music and speech but no songs
- When the Library is viewed at 1440 and 375 in light and dark
- Then Songs shows no count, the header total equals All and the sum of the type tab counts, and the Songs tab is empty
