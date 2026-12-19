import { Component, type ErrorInfo, type ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { Button } from "./Button"

/* ErrorBoundary: stops one broken render from blanking the page.

   Without it, an exception thrown while React renders unmounts the whole
   tree: the screen goes white. The curation page wraps each tab in one, so
   a crash replaces only that panel; the curation state lives in the
   Redux store, outside the tab, so "Try again" re-renders the tab against
   the same data. main.tsx adds a full-page one for errors outside a tab.

   The details are shown and copyable so reviewers can paste them into the
   feedback sheet.

   React's limits: errors in event handlers, async callbacks and timers
   aren't caught here, but they don't unmount the tree either.

   resetKey: changing it clears the error (the curation page passes the
   active tab, so leaving the tab and coming back retries). */

interface ErrorBoundaryProps {
  label?: string
  resetKey?: unknown
  fullPage?: boolean
  children?: ReactNode
}

interface ErrorBoundaryState {
  error: unknown
  hasError: boolean
  componentStack: string
  copied: boolean
}

const CLEAR: ErrorBoundaryState = { error: null, hasError: false, componentStack: "", copied: false }

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = CLEAR

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { error, hasError: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack || "" })
    console.error("[ErrorBoundary]", this.props.label || "", error, info.componentStack)
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) this.reset()
  }

  reset = () => this.setState(CLEAR)

  details(): string {
    const { error, componentStack } = this.state
    const message = error instanceof Error ? error.message : String(error)
    const stack = error instanceof Error ? error.stack : undefined
    return [
      `Where: ${this.props.label || "unknown"}`,
      `When: ${new Date().toISOString()}`,
      `Page: ${typeof window !== "undefined" ? window.location.href : ""}`,
      `Browser: ${typeof navigator !== "undefined" ? navigator.userAgent : ""}`,
      "",
      `Error: ${message}`,
      "",
      "Stack:",
      stack || "(none)",
      "",
      "Component stack:",
      componentStack.trim() || "(none)",
    ].join("\n")
  }

  copy = async () => {
    try {
      await navigator.clipboard.writeText(this.details())
      this.setState({ copied: true })
    } catch {
      // The clipboard can be blocked (permissions, non-secure origin); the
      // details are also in the selectable box below.
      this.setState({ copied: false })
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children
    const { fullPage = false } = this.props
    return (
      <div className={fullPage ? "min-h-screen bg-gray-50 p-8" : ""}>
        <div className="max-w-3xl mx-auto border border-red-200 border-l-4 border-l-red-500 bg-white rounded-md p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 flex-none mt-0.5" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-gray-900">
                {fullPage ? "The prototype hit an error" : "This section hit an error"}
              </h2>
              <p className="text-xs text-gray-700 mt-1">
                {fullPage
                  ? "Something went wrong outside a single tab, so the page couldn't recover on its own. Reloading starts fresh."
                  : "Your other tabs and everything you've entered are unaffected. Try again, or switch to another tab and come back."}
              </p>
              <p className="text-xs text-gray-700 mt-2">
                Please copy the details below into the feedback sheet, with what you clicked just before this appeared.
              </p>
              <div className="flex items-center gap-2 mt-3">
                {fullPage ? (
                  <Button size="sm" onClick={() => window.location.reload()}>Reload</Button>
                ) : (
                  <Button size="sm" onClick={this.reset}>Try again</Button>
                )}
                <Button size="sm" variant="outline" onClick={this.copy}>
                  {this.state.copied ? "Copied" : "Copy error details"}
                </Button>
              </div>
              <textarea
                readOnly
                value={this.details()}
                onFocus={(e) => e.target.select()}
                rows={8}
                className="mt-3 w-full text-[11px] font-mono text-gray-700 bg-gray-50 border border-gray-200 rounded p-2"
              />
            </div>
          </div>
        </div>
      </div>
    )
  }
}
