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
| `npm test` | Vitest suite (SVCv4 scoring rules, variant lookup) |
| `npm run build` | Type-checks, then builds into `dist/` |

## Layout

```text
src/
  pages/               Top-level screens (home, variant search, variant curation)
  components/tabs/     One folder per curation section
  components/modals/   Evidence entry forms (proband, case-control, functional, ...)
  components/ui/       Shared building blocks (badges, tables, modals, guidance)
  lib/scoring.ts       SVCv4 point calculations for every evidence code; the only place scoring rules live
  lib/variantResolver.ts  CAID lookup through the API's /api/external/allele-registry route
  lib/*Client.ts       Clients for external data sources (gnomAD, Ensembl, ClinVar, ...); moving behind the API
```

Type-check with `npm run build`, not `npx tsc --noEmit`: the root `tsconfig.json` only references the other configs, so `tsc` on it checks nothing.
