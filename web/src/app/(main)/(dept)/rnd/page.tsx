import { DeptScreen } from "../_components/DeptScreen";
import { TeamHome } from "../_components/TeamHome";

// /rnd — main screen + the team's items and members.
export default function RndPage() {
  return (
    <>
      <DeptScreen teamId="rnd" screenKey="" />
      <div className="mt-5">
        <TeamHome teamId="rnd" />
      </div>
    </>
  );
}