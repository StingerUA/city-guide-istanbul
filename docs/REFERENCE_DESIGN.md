# City Guide reference design

The traveler interface follows the HOME PAGE overview supplied on 22 October 2026. It contains exactly twelve categories in the supplied order, a weather card, exchange control, search, and five navigation actions. Listing cards show the venue name, district, photograph, and two actions: Reservation (or Work Time for venues without bookings) and How can I go?. Gallery, booking and branch-location flows retain their existing data and validation.

## Assets

- `public/images/city-guide-reference.jpg` is the unmodified overview supplied by the project owner. `components/reference-art.tsx` displays its individual category photographs and cloud background through SVG viewports.
- `public/category-icons/` holds one icon per subcategory and style: `{set}-{id}.webp`, 192 px, transparent. Sets: `p` premium 3D (in use), `c` 1980s comic, `m` mix of the two. `iconSet` in `lib/catalog-design.ts` picks the set. `?icons=p`, `?icons=m` or `?icons=c` in the address previews a set on the live site. Files without a prefix are the earlier toy-style set and are not shown. Chips show icons at 34 px; in dark mode they get a glow in the theme colour. Large PNG originals do not belong in this folder: it is served to visitors.
- Navigation and weather illustrations are SVG components. Each instance uses its own gradient identifiers.
- `public/fonts/Italianno-Regular.ttf` is the Italianno typeface from the Google Fonts repository. Its SIL Open Font License is included alongside the font.

The pink, blue and dark-green palettes are stored as a local display preference. Live weather and exchange data retain their existing providers and error states; the reference's sample temperature is not used as live data. No database, authentication, payment or access-control changes are part of this update.
