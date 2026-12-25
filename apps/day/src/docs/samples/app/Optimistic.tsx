import { useMutation } from "convex-elsewhere/react";
import { api } from "../convex/_generated/api";

// #region optimistic
export function useSetLoad() {
  return useMutation(api.shop.setLoad).withOptimisticUpdate((store, { courier, load }) => {
    const north = { zone: "north" };
    const now = store.getQuery(api.shop.couriers, north);
    if (now)
      store.setQuery(
        api.shop.couriers,
        north,
        now.map((one) => (one._id === courier ? { ...one, load } : one)),
      );
  });
}
// #endregion
