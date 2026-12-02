import { DeptScreen } from "../../_components/DeptScreen";
import { TeamHome } from "../../_components/TeamHome";

// /sales/pr — main screen + the team's items and members.
export default function PrPage() {
  return (
    <>
      <DeptScreen teamId="pr" screenKey="" />
      <div className="mt-5">
        <TeamHome teamId="pr" />
      </div>
    </>
  );
}