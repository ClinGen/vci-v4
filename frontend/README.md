# Frontend

The VCI v4 curation UI: React 19, Vite, TypeScript and Tailwind CSS. Setup, and how it fits with the backend, are in the [root README](../README.md).

```bash
nvm use          # Node version from .nvmrc
npm install
npm run dev      # http://localhost:5173, forwards /api/* to the API on port 8000
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run lint` | ESLint |
| `npm test` | Vitest suite (SVCv4 scoring rules, variant lookup, store) |
| `npm run build` | Type-checks, then builds into `dist/` |

## Layout

```text
src/
  pages/               Top-level screens (home, variant search, variant curation)
  components/tabs/     One folder per curation section
  components/forms/    Full-page evidence forms that take over the Clinical tab (proband, case-control)
  components/modals/   Evidence entry modals (functional evidence, informative variant)
  components/ui/       Shared building blocks (badges, tables, modals, guidance)
  store/               Redux store: record, section status, audit trail, navigation, tab inputs, ClinVar data, Literature candidates (conventions in store/index.ts)
  lib/scoring.ts       SVCv4 point calculations for every evidence code; the only place scoring rules live
  lib/curationDocument.ts  The shape a curation saves as; store slices hold their inputs in this shape
  lib/demoData.ts      Example external data (shaped like the real API results) until the screens use the API
  lib/demoLiteratureEntries.ts  Mock Literature-tab sources every record starts with, until sources come from other records
  lib/variantResolver.ts  CAID or ClinVar Variation ID lookup through the API's /api/external/allele-registry routes
  lib/*Client.ts       Clients for external data sources (gnomAD, Ensembl, ClinVar, ...); moving behind the API
```

Type-check with `npm run build`, not `npx tsc --noEmit`: the root `tsconfig.json` only references the other configs, so `tsc` on it checks nothing.
