// #region imports
import { useMutation, useQuery, World } from "convex-elsewhere/react";
import { api } from "../backend/_generated/api";
// #endregion

// #region Couriers
/** An ordinary part of your app. It does not know about worlds. */
function Couriers() {
  const couriers = useQuery(api.shop.couriers, { zone: "north" });
  const setLoad = useMutation(api.shop.setLoad);
  return (
    <ul>
      {couriers?.map(({ _id, name, load }) => (
        <li key={_id}>
          {name} carries {load}
          <button onClick={() => setLoad({ courier: _id, load: 0 })}>Send home</button>
        </li>
      ))}
    </ul>
  );
}
// #endregion

// #region SideBySide
export function SideBySide({ plan }: { plan: string }) {
  return (
    <>
      <Couriers />
      <World id={plan} closed={<p>This plan is over.</p>}>
        <Couriers />
        <Review />
      </World>
    </>
  );
}
// #endregion

// #region Review
/** Asked inside a world, so it tells about that world. */
function Review() {
  const plan = useQuery(api.plans.review);
  if (!plan) return null;
  return (
    <ul>
      {plan.changes.map((change) => (
        <li key={change.id}>
          {change.op} in {change.table}
        </li>
      ))}
      {plan.effects.map((effect) => (
        <li key={effect.id}>{effect.label}</li>
      ))}
    </ul>
  );
}
// #endregion
