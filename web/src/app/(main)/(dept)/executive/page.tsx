import { DeptScreen } from "../_components/DeptScreen";
import { TeamHome } from "../_components/TeamHome";

// /executive — main screen + the team's items and members.
export default function ExecutivePage() {
  return (
    <>
      <DeptScreen teamId="executive" screenKey="" />
      <div className="mt-5">
        <TeamHome teamId="executive" />
      </div>
    </>
  );
}