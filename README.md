# Rent Evidence Helper

[![Licence: AGPL-3.0-only](https://img.shields.io/badge/Licence-AGPL--3.0--only-black)](LICENCE)

Rent Evidence Helper is a browser-based tool for tenants in England who want to compare a rent or proposed rent increase with the Office for National Statistics (ONS) private-rent benchmark and prepare a calm written response.

It combines an official area-level benchmark, optional evidence from Property Market Intel, and editable dispute-support message templates. The app does not provide legal advice or decide the legal market rent.

This repository contains the source for the GitHub Pages version of the app.

See [changelog](CHANGELOG.md) for public app changes.

## Using version 2

Use a current browser with JavaScript enabled. Version 2 removes checks saved by version 1 when you open the app. You will need to enter your details again. This change leaves your separately stored API key and theme preference alone.

## What it does

- Compares the entered rent with the ONS monthly private-rent estimate for the selected Local Authority.
- Shows whether the rent is below, near, above or well above that area benchmark.
- Lets you optionally add your own Property Market Intel API key for live asking-rent listings.
- Lets you explicitly run a recent rented-record check through Property Market Intel when you want that extra context.
- Keeps ONS, live listings and recent rented records separate.
- Provides dispute-support message templates for evidence requests, informal negotiation, formal notice questions and tribunal-route preparation.
- Warns when a generated message may weaken your position.
- Links only to official guidance for rent-increase and tribunal routes.

## What it does not do

- It does not provide legal advice.
- It does not calculate tribunal deadlines.
- It does not decide whether a rent is lawful, unlawful, fair or unfair.
- It does not scrape Rightmove, Zoopla, OnTheMarket or other property portals.
- It does not provide a shared Property Market Intel API key.
- It does not send your inputs to third-party AI services.
- It does not create an account or use analytics.

## How to use it

1. Enter the rental property’s postcode.
2. Select the Local Authority manually.
3. Enter your current or proposed rent and select the rent period. The app converts weekly and yearly amounts to monthly rent for the ONS, live listing and rented-record comparisons.
4. Enter the number of bedrooms (1 to 10) and bathrooms (0 to 10) as whole numbers. The ONS groups properties with four or more bedrooms together. This check cannot compare a home with no separate bedroom.
5. Select the situation: current rent only, informal proposed increase, or Form 4A / section 13 notice.
6. For optional live listings, enter your Property Market Intel (PMI) key and select the listings box after checking the price basis and your terms.
7. Select **Start check** and review the ONS result first.
8. You can then choose a separate search for recent rented records.
9. Use the dispute-support section to prepare a message, then edit it before sending.

## Evidence sources

### ONS benchmark

The main result uses the ONS Price Index of Private Rents monthly price statistics. This area-level Local Authority benchmark is not a figure for the individual postcode or property.

### Property Market Intel

Enter only the API key, without quotes or an authorisation header. A saved key alone never starts a PMI search. Check your licence and confirm with PMI that the prices for the search you want are in pounds per month. If you are unsure, leave the box unticked and use the ONS comparison.

Each [live listings request](https://www.propertymarketintel.com/api-docs/reference/listings) costs one credit. The app checks the rental type in the response and excludes records with conflicting types, currencies or rent periods. Only a numeric price is usable, and you must confirm its monthly basis for each search. A missing listing date, property type or postcode sector stays unknown.

The app treats live rental listings as asking-rent context. They are not achieved rents and not a tribunal decision.

The app requests recent rented records only when you choose **Run recent rented-record check**. Each [rented-record request](https://www.propertymarketintel.com/api-docs/reference/prices-comparables) may cost five credits. In this tab, the app waits ten seconds between requests and never retries automatically. Reloading the page resets the timer. The app uses only records from the last 12 months and excludes exact addresses, UPRNs and full postcodes from the evidence shown.

### Official guidance

For England, check the [tribunal guidance and deadlines](https://www.gov.uk/guidance/apply-for-an-open-market-rent-determination) while discussions continue. Sending a message does not pause a deadline. For Northern Ireland, see the [Department for Communities guidance](https://www.communities-ni.gov.uk/articles/sections-7-12-private-tenancies-act-northern-ireland-2022).

## Privacy

The app runs in the browser.

Your full postcode stays in the browser. Each optional search sends PMI your key and bedroom count. Live listings use the postcode district. Rented records use the postcode sector and the date range.

PMI evidence stays out of browser storage and draft messages by default. Select **Save PMI listings** or **Save PMI rented records** only if your licence permits local storage. Starting a new check resets both choices. Only add a median to a message if your licence allows you to share it. Check any requirements for crediting PMI before you send the message.

The browser saves your form details and the ONS edition when storage is available. The app recalculates the comparison when you reopen the check. When the ONS figures change, the app removes the old comparison and any PMI evidence. It keeps your form details, including your postcode. Review them and select **Start check** to compare your rent again. Live listings are off by default for this new check. Recent rented records always require a separate request.

The Property Market Intel API key stays in the current tab unless you choose to remember it on this device. **Clear saved details** or **Clear saved result** removes the saved check, including your form details. **Clear key** removes the API key separately.

The browser generates dispute-support messages from the result and selected options.

## Contributing

Bug reports, focused fixes and documentation improvements are welcome.

Use Node.js 24.15.0 or later in the 24.x series and npm. From the repository root, install the locked dependencies and run the checks:

```sh
npm ci
npm test
npm run test:ingest
npm run typecheck
npm run build
```

`npm run test:ingest` runs the ingestion and publishing tests with Python 3 and Git. The revision tests use a temporary local Git repository. `npm run lint` runs the same TypeScript check as `npm run typecheck`. To inspect the static build locally, run `npm run preview -- --host localhost --port 4173 --strictPort` and open `http://localhost:4173/Rent-Evidence-Helper/`. Keep the generated `dist/` directory out of commits.

Keep changes narrow, test the flow you changed, and include the checks or manual verification that match the touched area. Do not include API keys, raw Property Market Intel responses, full addresses, UPRNs, private tenant notes or other personal data in issues, commits, fixtures or screenshots.

Please report security or privacy issues privately instead of publishing exploit details.

### Refreshing ONS data

For an ONS refresh, `npm run ingest:ons:pipr` discovers the current workbook. To select a URL, pass `-- --source-url URL`. The script still checks the current ONS release. For a local workbook, use `-- --input FILE --release-date YYYY-MM-DD --next-release YYYY-MM-DD`. The two dates apply only to local files. Choose one source per run.

### Publishing to GitHub Pages

A normal push to `main` triggers **Build GitHub Pages artifact**. The ONS workflow pushes changed data with `GITHUB_TOKEN`. That push does not trigger another Pages run, so the ONS workflow publishes the data itself. Both workflows use Node.js 24.

The Pages deployment job and the ONS refresh job share the `github-pages` queue. Up to 100 jobs can wait without replacing one another. Each publisher checks the current tip of `main` just before deployment. Pages checks the commit used for the build. ONS checks the data commit it pushed, which differs from the starting commit shown for the run.

### Recover a failed ONS publishing run

After a failure or cancellation, wait for any deployment in progress to finish. A successful job can skip publication when the data is unchanged or the revision is out of date. Inspect **Check Pages revision** and the actual deployment step. If a newer run has published the current revision, no further run is needed.

1. Confirm the data commit is on `main`. If the push was interrupted, check the branch directly. If the data is missing, resolve the failure and start a fresh **Refresh ONS rent benchmark data** run on `main`. Continue only if the data is on `main` and still needs publishing.
2. In GitHub **Actions**, open **Build GitHub Pages artifact**, select **Run workflow**, choose `main` and start the run. This builds the selected revision without a new data commit.
3. Confirm **Deploy artifact** ran and succeeded for the current `main`. If it was skipped, check the newer run. In a rent check on the published site, compare **ONS period** and **Release checked** with `src/data/official-rent-benchmarks.json` at the published commit.

Start a fresh Pages run because rerunning an old workflow uses its original commit. Another ONS refresh can skip publication if the data is already committed. **Check source freshness** checks external sources. Verify the published data using step 3.

## Licence

This project uses the [GNU Affero General Public License version 3 only](LICENCE "GNU Affero General Public License version 3 only"). You may use, change and distribute it under the licence terms.

The project name, branding and public presentation are not granted as trade marks or endorsements by the software licence. See [notice](NOTICE "AGPLv3 Notice") for project notices, external-source boundaries and data-source notes.
