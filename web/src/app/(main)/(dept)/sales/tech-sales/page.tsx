import { DeptScreen } from "../../_components/DeptScreen";
import { TeamHome } from "../../_components/TeamHome";

// /sales/tech-sales — main screen + the team's items and members.
export default function TechSalesPage() {
  return (
    <>
      <DeptScreen teamId="tech-sales" screenKey="" />
      <div className="mt-5">
        <TeamHome teamId="tech-sales" />
      </div>
    </>
  );
}