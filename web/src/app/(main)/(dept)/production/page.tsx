import { DeptScreen } from "../_components/DeptScreen";
import { TeamHome } from "../_components/TeamHome";

// /production — main screen + the team's items and members.
export default function ProductionPage() {
  return (
    <>
      <DeptScreen teamId="production" screenKey="" />
      <div className="mt-5">
        <TeamHome teamId="production" />
      </div>
    </>
  );
}