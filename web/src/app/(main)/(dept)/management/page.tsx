import { DeptScreen } from "../_components/DeptScreen";
import { TeamHome } from "../_components/TeamHome";

// /management — main screen + the team's items and members.
export default function ManagementPage() {
  return (
    <>
      <DeptScreen teamId="management" screenKey="" />
      <div className="mt-5">
        <TeamHome teamId="management" />
      </div>
    </>
  );
}