import { useAppSelector } from "../../store/hooks";
import { selectActiveTab } from "../../store/slices/ui";
import { Card, CardContent } from "../ui/Card";
import { EmptyState } from "../ui/ExtIcon";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import GeneralInformation from "./external-database/GeneralInformation";
import Population from "./population/Population";
import Clinical from "./clinical/Clinical";
import PredictedEffect from "./predicted-effect/PredictedEffect";
import Functional from "./functional/Functional";
import InformativeVariants from "./informative-variants/InformativeVariants";
import Gene from "./gene/Gene";
import Summary from "./summary/Summary";
import AuditTrail from "./audit-trail/AuditTrail";
import Literature from "./literature/Literature";

const TabContent = () => {
  const activeTab = useAppSelector(selectActiveTab);

  const renderTabContent = () => {
    switch (activeTab) {
      case "general-information":
        return <GeneralInformation />
      case "population":
        return <Population />
      case "clinical":
        return <Clinical />
      case "predicted-effect":
        return <PredictedEffect />
      case "functional":
        return <Functional />
      case "informative-variants":
        return <InformativeVariants />
      case "gene":
        return <Gene />
      case "summary":
        return <Summary />
      case "audit-trail":
        return <AuditTrail />
      case "literature-for-variant":
        return <Literature />
      default:
        return <Card tone="reference"><CardContent><EmptyState /></CardContent></Card>
    }
  }

  // Per tab: a render crash replaces only this panel. Curation state is in
  // the store, outside it, so "Try again" re-renders against the same data.
  return (
    <ErrorBoundary label={`Tab: ${activeTab}`} resetKey={activeTab}>
      <div className="space-y-6">{renderTabContent()}</div>
    </ErrorBoundary>
  );
}

export default TabContent;
