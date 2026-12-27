# MM·PP Practice Lab

A free practice system for **SAP MM and PP** in S/4HANA style. It runs completely in your browser: no login, no server, nothing to install.

**Open it: https://krishnamoorthypandey.github.io/sap-mm-pp-lab/**

> Training simulator. Not SAP software, not affiliated with SAP SE.

## How to start

1. Open the link and choose the **Learning** tab, then **Learn SAP MM and PP with the 80/20 rule**.
2. Start with lesson 1. Press **Open** next to a task to go to the right transaction.
3. Follow the lesson guide next to the screen. Tasks tick themselves when you post the right thing.
4. Click a field label (or press **F1**) for an explanation. Press **F4** for a list of values.
5. Made a mess? Avatar menu → **Reset practice data**. Use **Export data** to keep a backup.

## What you can practise

- **Procure-to-pay:** material, business partner, info record, requisition, purchase order, release, goods receipt, quality stock, invoice, blocked invoice.
- **Plan-to-produce:** BOM, work center, routing, demand, MRP, planned order, production order, issue, confirmation with backflush, goods receipt, TECO and order costs.
- **The accounting behind it:** each posting creates a balanced document with BSX, WRX, PRD, GBB and the other keys, shown next to the material document.
- **Tables:** SE16N shows your own data as MARA, EKPO, MATDOC, ACDOCA, AFKO and more.
- **Learning path:** 13 lessons with 48 self-checking tasks, a 21-day plan, a cheat sheet and 28 interview questions with answers.

Type a T-code in the search field, or `/nME21N` in the command field, as in a real system.

## Screenshots

| Launchpad                                                 | Purchase order (ME21N)                                 |
| --------------------------------------------------------- | ------------------------------------------------------ |
| ![Launchpad with tiles](docs/screenshots/1-launchpad.png) | ![Create Purchase Order](docs/screenshots/2-me21n.png) |

| Goods receipt with accounting document (MIGO)                                            | Stock/requirements list (MD04)                        |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| ![Material document and its accounting document](docs/screenshots/3-migo-accounting.png) | ![MD04 after an MRP run](docs/screenshots/4-md04.png) |

| Production order costs (CO03)                                        | Learning path on the phone                                                             |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| ![Planned and actual order costs](docs/screenshots/5-co03-costs.png) | <img src="docs/screenshots/6-learn-phone.png" alt="Learn page on a phone" width="260"> |

## Where it is simpler than a real system

- One company code, plant, controlling area and currency (INR). The posting period is always open.
- Scheduling counts calendar days, and there is no capacity planning.
- MRP takes the BOM and routing directly. You do not need a production version, which a real S/4HANA system requires.
- Payment (F110), taxes, batches, serial numbers and order settlement are explained in the lessons but not simulated.
- Document numbers, prices and names are invented. Your data stays in this browser until you clear it.

## For developers

Needs a current Node.js LTS version.

```bash
npm ci
npm run dev          # local server
npm test             # engine tests (Vitest)
npx playwright install chromium && npm run e2e   # browser tests, 1280 px and 390 px
npm run lint         # ESLint and Prettier
npm run screenshots  # refresh the pictures above
npm run build        # production build in dist/
```

| Folder                               | Content                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| `src/engine`                         | Business logic without any UI: stock, valuation, account determination, MRP, orders |
| `src/transactions/mm`, `pp`, `tools` | One file per group of transactions                                                  |
| `src/learning`                       | Lessons, plan, cheat sheet, interview questions                                     |
| `src/shell`                          | Launchpad, shell bar, transaction frame, F1 and F4 help                             |
| `src/store`                          | State, `localStorage`, backup and migration                                         |
| `tests`, `e2e`                       | Vitest and Playwright tests                                                         |

Every push to `main` runs the unit tests and the build, then deploys to GitHub Pages.

The interface uses [UI5 Web Components for React](https://github.com/SAP/ui5-webcomponents-react) (Apache 2.0). Lists use plain HTML tables with the same theme, because they scroll sideways better on phones.

## License

[MIT](LICENSE)
