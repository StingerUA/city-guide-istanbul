# City Guide reference design

The traveler interface follows the HOME PAGE overview supplied on 22 October 2026. It contains exactly twelve categories in the supplied order, a weather card, exchange control, search, and five navigation actions. Listing cards show the venue name, district, photograph, and two actions: Reservation (or Work Time for venues without bookings) and How can I go?. Gallery, booking and branch-location flows retain their existing data and validation.

## Assets

- `public/images/city-guide-reference.jpg` is the unmodified overview supplied by the project owner. `components/reference-art.tsx` displays its individual category photographs and cloud background through SVG viewports.
- `public/category-icons/` holds one soft-3D icon per subcategory (`{id}.webp`, 192 px, transparent). They were generated from one style reference (the canoe) with a fixed palette: hot pink #E0457B, magenta #B0257A, sunset orange #FF8A3D, turquoise #2EC4C6, cream #FFE9D6, cobalt #2C3E9E; warm key light from the upper left, pink rim light on the right, no base, plain grey background removed afterwards. Chips show them at 34 px; in dark mode they get a glow in the theme colour.
- Navigation and weather illustrations are SVG components. Each instance uses its own gradient identifiers.
- `public/fonts/Italianno-Regular.ttf` is the Italianno typeface from the Google Fonts repository. Its SIL Open Font License is included alongside the font.

The pink, blue and dark-green palettes are stored as a local display preference. Live weather and exchange data retain their existing providers and error states; the reference's sample temperature is not used as live data. No database, authentication, payment or access-control changes are part of this update.
