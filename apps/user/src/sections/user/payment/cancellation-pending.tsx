import { useTranslation } from "react-i18next";

export function CancellationPending() {
  const { t } = useTranslation("order");
  return (
    <div className="mx-auto grid max-w-sm gap-3 text-center" role="status">
      <h3 className="font-bold text-2xl">
        {t("cancelPending", "Cancellation pending")}
      </h3>
      <p className="text-muted-foreground text-sm">
        {t("cancelPendingHint", "Checking payment status. Please do not pay.")}
      </p>
    </div>
  );
}
