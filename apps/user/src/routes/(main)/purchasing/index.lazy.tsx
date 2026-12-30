import { createLazyFileRoute, Navigate } from "@tanstack/react-router";
import { useGlobalStore } from "@/stores/global";

export const Route = createLazyFileRoute("/(main)/purchasing/")({
  component: PurchasingRedirect,
});

function PurchasingRedirect() {
  const { isLoadingUser, user } = useGlobalStore();
  if (isLoadingUser) return null;

  return <Navigate replace to={user ? "/subscribe" : "/auth"} />;
}
