# Changelog

This changelog records notable user-facing changes to Rent Evidence Helper.

This project uses semantic versioning for public app updates.

## [2.0.0] – 2026-12-24

- **Enter your details again after upgrading.** Version 2 clears checks saved by version 1. Your separately stored API key and theme preference are unaffected.
- Use a current browser with JavaScript enabled. The app now uses native browser dialogs and no longer targets older browsers.
- Enter a whole number of bedrooms from 1 to 10. The app only uses the corresponding ONS bedroom group. It shows the official comparison while a PMI search is running.
- Paste the PMI key alone. The app checks numeric prices and leaves missing property details and listing dates unknown. It checks saved figures against the individual rents before displaying them again.

## [1.0.4] – 2026-12-24

- Each optional PMI search now shows its credit cost and asks you to confirm that prices are monthly. The app checks the rental type and skips conflicting records.
- You choose separately whether to save PMI evidence or include a median in a draft. The app removes older PMI evidence saved without this choice. A valid saved check keeps its ONS result if the ONS figures are unchanged.
- The tribunal draft now calls for checking deadlines while discussions continue. The scope panel links to official guidance for Northern Ireland.
- Updated the development server and test dependencies to address security advisories.

## [1.0.3] – 2026-12-24

- When the ONS figures change, you can review your saved details and start a new check or clear them. The app removes the old comparison and any PMI evidence.
- Fixed the comparison with recent PMI rented records for weekly and yearly rents. The panel now converts your rent to a monthly amount before comparing it with the median, including when you reopen a saved check.

## [1.0.2] – 2026-10-06

- Prevented late PMI responses from restoring results after form edits or clearing a saved result.
- Clarified that the current Form 4A / section 13 guidance covers private assured tenancies in England; other tenancy types and older notices may follow different rules.
- Rechecked the linked official guidance on 6 October 2026.
- Updated development tooling to Vite 8 and Vitest 5. Contributors should use Node.js 24.

## Data updates

- 2026-12-18: Refreshed ONS benchmark data to the 2026-12-16 ONS PIPR edition (period 2026-11-01).

- 2026-11-18: Refreshed ONS benchmark data to the 2026-11-18 ONS PIPR edition (period 2026-10-01).

- 2026-10-21: Refreshed ONS benchmark data to the 2026-10-21 ONS PIPR edition (period 2026-09-01).

- 2026-09-18: Refreshed ONS benchmark data to the 2026-09-16 ONS PIPR edition (period 2026-08-01).

- 2026-08-20: Refreshed ONS benchmark data to the 2026-08-19 ONS PIPR edition (period 2026-07-01).

- 2026-07-22: Refreshed ONS benchmark data to the 2026-07-22 ONS PIPR edition (period 2026-06-01).

- 2026-06-18: Refreshed ONS benchmark data to the 2026-06-17 ONS PIPR edition (period 2026-05-01).

## [1.0.1] – 2026-06-02

### Changed

- Changed the property-type option from `House` to `House/Bungalow` so bungalow
  users do not need to guess which category to use.
- Reworded empty Property Market Intel live-listing messages to use
  `postcode district` instead of the technical term `outcode`.
- Added the dynamically derived postcode district to the PMI no-listings message
  when the app can parse the entered postcode.

### Fixed

- Added missing full stops to live-evidence range-spread helper text.

## [1.0.0] – 2026-06-01

### Added

- First public-ready version of Rent Evidence Helper.
- ONS Local Authority rent benchmark comparison for rental properties in
  England.
- Optional user-owned Property Market Intel live asking-rent evidence.
- Optional recent rented-record check using the user’s own Property Market
  Intel API key.
- Dispute Support message templates for evidence requests, informal
  negotiation, formal notice questions and tribunal-route preparation.
- Advisor guardrails that warn when a generated message may weaken the user’s
  position.
- Local browser storage for the latest result, with separate controls for
  clearing the saved result and the API key.
- Dark mode, responsive layout and accessible how-it-works, privacy and scope
  panels.

### Notes

- The app is informational and does not provide legal advice.
- ONS data is an area-level benchmark, not a decision about an individual rent.
- Property Market Intel evidence is optional context and uses the user’s own
  API key.
- The app does not scrape property portals and does not include a shared API
  key.
