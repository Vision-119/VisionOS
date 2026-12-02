import { DeptScreen } from "../../_components/DeptScreen";
import { TeamHome } from "../../_components/TeamHome";

// /sales/sales-planning — main screen + the team's items and members.
export default function SalesPlanningPage() {
  return (
    <>
      <DeptScreen teamId="sales-planning" screenKey="" />
      <div className="mt-5">
        <TeamHome teamId="sales-planning" />
      </div>
    </>
  );
}