import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { AlertTriangle, Search } from "lucide-react"
import { Button } from "../components/ui/Button"
import { DEMO_RESOLVED_VARIANT } from "../lib/demoData"
import { lookUpVariant, type ResolvedVariant } from "../lib/variantResolver"
import { useAppDispatch } from "../store/hooks"
import { openRecord } from "../store/openRecord"

const DEMO_CAID = DEMO_RESOLVED_VARIANT.caid
const REGISTRY_LANDING = "https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/landing"

const SUGGESTED_VARIANTS = [
  { caid: DEMO_CAID, label: "demo data" },
  { caid: "CA015944", label: "missense" },
  { caid: "CA10601258", label: "splicing" },
  { caid: "CA415078874", label: "nonsense" },
]

export default function VariantSearch() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const [input, setInput] = useState(DEMO_CAID)
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "success">("idle")
  const [error, setError] = useState("")
  // Every record the lookup found: one for a CAID, one or more for a ClinVar Variation ID.
  const [matches, setMatches] = useState<ResolvedVariant[]>([])
  const [resolved, setResolved] = useState<ResolvedVariant | null>(null)

  const changeInput = (value: string) => {
    setInput(value)
    setStatus("idle")
    setError("")
    setMatches([])
    setResolved(null)
  }

  const handleLookup = async () => {
    if (!input.trim()) return
    setStatus("loading")
    setError("")
    setResolved(null)
    try {
      const found = await lookUpVariant(input)
      setMatches(found)
      setResolved(found.length === 1 ? found[0] : null)
      setStatus("success")
    } catch (err: unknown) {
      setStatus("error")
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  // A record is only opened for a variant the Allele Registry resolved.
  const continueWith = (variant: ResolvedVariant) => {
    dispatch(openRecord(variant))
    navigate("/classification")
  }

  return (
    <div className="h-[calc(100vh-7rem)] flex items-center justify-center px-4">
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <h1 className="font-serif text-xl font-bold text-gray-900">Enter your variant</h1>
          <p className="text-xs text-gray-600 mt-1.5">
            Look up a{" "}
            <a href={REGISTRY_LANDING} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
              ClinGen Allele Registry
            </a>{" "}
            CAID or a ClinVar Variation ID to start a new curation record.
          </p>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-5">
          <label htmlFor="variant-query" className="text-xs font-semibold text-gray-700 block mb-1">
            CAID or ClinVar Variation ID
          </label>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <input
                id="variant-query"
                className="w-full border rounded-md p-2.5 font-mono text-xs"
                list="variant-suggestions"
                placeholder="e.g. CA015944 or VCV000177629"
                value={input}
                onChange={(e) => changeInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLookup()}
                autoFocus
              />
              <datalist id="variant-suggestions">
                {SUGGESTED_VARIANTS.map((v) => <option key={v.caid} value={v.caid} label={v.label} />)}
              </datalist>
            </div>
            <Button onClick={handleLookup} disabled={status === "loading" || !input.trim()} className="gap-2 flex-none">
              <Search className="h-4 w-4" /> {status === "loading" ? "Looking up..." : "Look up"}
            </Button>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
            <span>Suggested:</span>
            {SUGGESTED_VARIANTS.map((v) => (
              <button
                key={v.caid}
                type="button"
                onClick={() => changeInput(v.caid)}
                className="inline-flex items-center gap-1 font-mono px-2 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
              >
                {v.caid} <span className="font-sans text-blue-500">({v.label})</span>
              </button>
            ))}
          </div>

          {status === "error" && (
            <div className="mt-3 border border-red-200 bg-red-50 rounded-md p-3">
              <p className="text-xs text-red-700 flex items-start gap-1.5">
                <AlertTriangle className="h-4 w-4 flex-none mt-0.5" /> {error}
              </p>
              <div className="mt-2.5">
                <Button size="sm" variant="outline" onClick={handleLookup}>Try again</Button>
              </div>
            </div>
          )}

          {status === "success" && matches.length > 1 && !resolved && (
            <div className="mt-3 border border-blue-200 bg-blue-50 rounded-md p-3">
              <p className="text-xs text-blue-900 font-medium">
                {matches.length} Allele Registry records have this ClinVar Variation ID. Pick one:
              </p>
              <ul className="mt-2 space-y-1">
                {matches.map((m) => (
                  <li key={m.caid}>
                    <button
                      type="button"
                      onClick={() => setResolved(m)}
                      className="w-full text-left text-xs rounded border border-blue-200 bg-white px-2 py-1.5 hover:bg-blue-100"
                    >
                      <span className="font-mono font-medium">{m.caid}</span>
                      {m.communityStandardTitle && <span className="font-mono text-gray-600"> {m.communityStandardTitle}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {status === "success" && resolved && (
            <div className="mt-3 border border-green-200 bg-green-50 rounded-md p-3">
              <p className="text-xs text-green-800 font-medium">Resolved {resolved.caid}</p>
              <dl className="text-xs text-gray-700 mt-1.5 space-y-0.5">
                {resolved.communityStandardTitle && <div><dt className="inline font-medium">Variant: </dt><dd className="inline font-mono">{resolved.communityStandardTitle}</dd></div>}
                {resolved.geneSymbol && <div><dt className="inline font-medium">Gene: </dt><dd className="inline">{resolved.geneSymbol}</dd></div>}
                {resolved.clinvarId && <div><dt className="inline font-medium">ClinVar Variation ID: </dt><dd className="inline font-mono">{resolved.clinvarId}</dd></div>}
              </dl>
              {resolved.caid !== DEMO_CAID && (
                <p className="text-xs text-gray-600 mt-2">
                  Until live data is connected, only the demo variant ({DEMO_CAID}) has gnomAD, Ensembl VEP, Linked Data Hub and ClinVar data. Other variants show a &quot;not connected yet&quot; message in those places.
                </p>
              )}
              <div className="mt-2.5 flex gap-2">
                <Button size="sm" onClick={() => continueWith(resolved)}>Continue to record →</Button>
                {matches.length > 1 && (
                  <Button size="sm" variant="outline" onClick={() => setResolved(null)}>Pick another</Button>
                )}
              </div>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-gray-100">
            <p className="text-xs text-gray-500">Looks up the ClinGen Allele Registry to resolve variant identifiers.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
