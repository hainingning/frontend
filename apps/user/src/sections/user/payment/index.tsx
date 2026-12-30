"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Separator } from "@workspace/ui/components/separator";
import { Icon } from "@workspace/ui/composed/icon";
import { queryOrderDetail } from "@workspace/ui/services/user/order";
import { purchaseCheckout } from "@workspace/ui/services/user/portal";
import { formatDate } from "@workspace/ui/utils/formatting";
import { useCountDown } from "ahooks";
import { addMinutes, format } from "date-fns";
import { QRCodeCanvas } from "qrcode.react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Display } from "@/components/display";
import { useIsPaymentReturn, useOrderNo } from "@/hooks/use-order-no";
import {
  notifyPaymentSuccess,
  usePaymentWindow,
} from "@/hooks/use-payment-window";
import { SubscribeBilling } from "@/sections/subscribe/billing";
import { SubscribeDetail } from "@/sections/subscribe/detail";
import { useGlobalStore } from "@/stores/global";
import { encodeOrderNoForSearch } from "@/utils/order-no";
import { CancellationPending } from "./cancellation-pending";
import StripePayment from "./stripe";

async function checkoutOrder(orderNo: string) {
  const { data } = await purchaseCheckout({
    orderNo,
    returnUrl: `${window.location.origin}${window.location.pathname}#/payment?payment_return=1&order_no=${encodeOrderNoForSearch(orderNo)}`,
  });
  return data.data;
}

export default function Page() {
  const { t } = useTranslation("order");
  const { getUserInfo } = useGlobalStore();
  const order_no = useOrderNo();
  const isPaymentReturn = useIsPaymentReturn();
  const [enabled, setEnabled] = useState<boolean>(!!order_no);

  useEffect(() => {
    if (order_no) {
      setEnabled(true);
    }
  }, [order_no]);

  const { data, isFetchedAfterMount, isSuccess } = useQuery({
    enabled: enabled && !!order_no,
    queryKey: ["queryOrderDetail", order_no],
    queryFn: async () => {
      const { data } = await queryOrderDetail({ order_no: order_no! });
      const detail = data?.data;
      if (detail?.status !== 1 && detail?.status !== 2) {
        getUserInfo();
        setEnabled(false);
      }
      return data?.data;
    },
    refetchOnMount: "always",
    refetchInterval: (query) =>
      query.state.data?.cancel_pending ? 30_000 : 3000,
  });

  useEffect(() => {
    if (data?.status !== 2) return;
    const timer = window.setTimeout(() => setEnabled(false), 120_000);
    return () => window.clearTimeout(timer);
  }, [data?.status, order_no]);

  const paymentWindowRef = usePaymentWindow(
    order_no,
    Boolean(data?.cancel_pending || (data?.status && data.status !== 1))
  );
  const canPay =
    isFetchedAfterMount &&
    isSuccess &&
    data?.status === 1 &&
    !data.cancel_pending &&
    data.payment?.enable !== false;
  const retryPayment = useMutation({
    mutationFn: checkoutOrder,
    onSuccess: (result, requestedOrder) => {
      if (
        requestedOrder === order_no &&
        canPay &&
        result?.type === "url" &&
        result.checkout_url
      ) {
        window.location.assign(result.checkout_url);
      }
    },
    retry: false,
  });

  const { data: payment } = useQuery({
    enabled: !isPaymentReturn && !!order_no && canPay,
    queryKey: ["purchaseCheckout", order_no],
    queryFn: async ({ signal }) => {
      const checkout = await checkoutOrder(order_no!);
      if (
        !signal.aborted &&
        checkout?.type === "url" &&
        checkout.checkout_url
      ) {
        paymentWindowRef.current = window.open(checkout.checkout_url, "_blank");
      }
      return checkout;
    },
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });

  useEffect(() => {
    if (
      data?.status &&
      [2, 5].includes(data.status) &&
      isPaymentReturn &&
      order_no
    ) {
      notifyPaymentSuccess(order_no);
      window.close();
    }
  }, [data?.status, isPaymentReturn, order_no]);

  const [countDown, formattedRes] = useCountDown({
    targetDate:
      data &&
      format(addMinutes(data?.created_at, 15), "yyyy-MM-dd'T'HH:mm:ss.SSSxxx"),
  });

  const { hours, minutes, seconds } = formattedRes;

  const countdownDisplay =
    countDown > 0 ? (
      <>
        {hours.toString().length === 1 ? `0${hours}` : hours} :{" "}
        {minutes.toString().length === 1 ? `0${minutes}` : minutes} :{" "}
        {seconds.toString().length === 1 ? `0${seconds}` : seconds}
      </>
    ) : payment?.type === "url" ? (
      t("paymentCheck", "Check the order before paying again.")
    ) : (
      t("timeExpired", "Time Expired")
    );

  return (
    <div className="container grid gap-4 pt-16 xl:grid-cols-2">
      <Card className="order-2 gap-0 xl:order-1">
        <CardHeader className="flex flex-row items-start">
          <div className="grid gap-0.5">
            <CardTitle className="flex flex-col text-lg">
              {t("orderNumber", "Order Number")}
              <span>{data?.order_no}</span>
            </CardTitle>
            <CardDescription>
              {t("createdAt", "Created At")}: {formatDate(data?.created_at)}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 p-6 text-sm">
          <div className="font-semibold">
            {t("paymentMethod", "Payment Method")}
          </div>
          <dl className="grid gap-3">
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">
                <Badge>{data?.payment.name || data?.payment.platform}</Badge>
              </dt>
            </div>
          </dl>
          <Separator />

          {data?.type && [1, 2].includes(data.type) && (
            <SubscribeDetail
              subscribe={{
                ...data?.subscribe,
                quantity: data?.quantity,
              }}
            />
          )}
          {data?.type === 3 && (
            <>
              <div className="font-semibold">
                {t("resetTraffic", "Reset Traffic")}
              </div>
              <ul className="grid grid-cols-2 gap-3 *:flex *:items-center *:justify-between lg:grid-cols-1">
                <li className="flex items-center justify-between">
                  <span className="line-clamp-2 flex-1 text-muted-foreground">
                    {t("resetPrice", "Reset Price")}
                  </span>
                  <span>
                    <Display type="currency" value={data.amount} />
                  </span>
                </li>
              </ul>
            </>
          )}

          {data?.type === 4 && (
            <>
              <div className="font-semibold">
                {t("balanceRecharge", "Balance Recharge")}
              </div>
              <ul className="grid grid-cols-2 gap-3 *:flex *:items-center *:justify-between lg:grid-cols-1">
                <li className="flex items-center justify-between">
                  <span className="line-clamp-2 flex-1 text-muted-foreground">
                    {t("rechargeAmount", "Recharge Amount")}
                  </span>
                  <span>
                    <Display type="currency" value={data.amount} />
                  </span>
                </li>
              </ul>
            </>
          )}
          <Separator />
          <SubscribeBilling
            order={{
              ...data,
              unit_price: data?.subscribe?.unit_price,
              show_original_price: data?.subscribe?.show_original_price,
            }}
          />
        </CardContent>
      </Card>
      <Card className="order-1 flex flex-auto items-center justify-center xl:order-2">
        <CardContent className="py-16">
          {data?.status === 2 && (
            <p className="text-center" role="status">
              {t(
                "paymentProcessing",
                "Payment received. Processing your order."
              )}
            </p>
          )}
          {data?.cancel_pending && <CancellationPending />}
          {data?.status === 1 &&
            !data.cancel_pending &&
            data.payment?.enable === false && (
              <p className="text-center" role="status">
                {t(
                  "paymentDisabled",
                  "This payment method is disabled. If you have paid, do not pay again."
                )}
              </p>
            )}
          {isPaymentReturn && canPay && (
            <p className="text-center" role="status">
              {t("paymentCheck", "Check the order before paying again.")}
            </p>
          )}
          {data?.status === 5 && (
            <div className="flex flex-col items-center gap-8 text-center">
              <h3 className="font-bold text-2xl tracking-tight">
                {t("paymentSuccess", "Payment Success")}
              </h3>
              <Icon
                className="text-7xl text-green-500"
                icon="mdi:success-circle-outline"
              />
              <div className="flex gap-4">
                <Button asChild>
                  <Link to="/dashboard">
                    {t("subscribeNow", "Subscribe Now")}
                  </Link>
                </Button>
                <Button variant="outline">
                  <Link to="/document">
                    {t("viewDocument", "View Document")}
                  </Link>
                </Button>
              </div>
            </div>
          )}
          {!isPaymentReturn && canPay && payment?.type === "url" && (
            <div className="flex flex-col items-center gap-8 text-center">
              <h3 className="font-bold text-2xl tracking-tight">
                {t("waitingForPayment", "Waiting For Payment")}
              </h3>
              <p className="flex items-center font-bold text-3xl">
                {countdownDisplay}
              </p>
              <Icon
                className="text-7xl text-muted-foreground"
                icon="mdi:access-time"
              />
              <div className="flex gap-4">
                <Button
                  disabled={retryPayment.isPending}
                  onClick={() => {
                    if (
                      paymentWindowRef.current &&
                      !paymentWindowRef.current.closed
                    ) {
                      paymentWindowRef.current.focus();
                    } else if (order_no) {
                      retryPayment.mutate(order_no);
                    }
                  }}
                >
                  {t("goToPayment", "Go To Payment")}
                </Button>
                <Button variant="outline">
                  <Link to="/subscribe">
                    {t("productList", "Product List")}
                  </Link>
                </Button>
              </div>
            </div>
          )}

          {canPay && payment?.type === "qr" && (
            <div className="flex flex-col items-center gap-8 text-center">
              <h3 className="font-bold text-2xl tracking-tight">
                {t("scanToPay", "Scan To Pay")}
              </h3>
              <p className="flex items-center font-bold text-3xl">
                {countdownDisplay}
              </p>
              <QRCodeCanvas
                imageSettings={{
                  src: "./assets/payment/alipay_f2f.svg",
                  width: 24,
                  height: 24,
                  excavate: true,
                }}
                size={208}
                value={payment?.checkout_url || ""}
              />
              <div className="flex gap-4">
                <Button asChild>
                  <Link to="/subscribe">
                    {t("productList", "Product List")}
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/order">{t("orderList", "Order List")}</Link>
                </Button>
              </div>
            </div>
          )}

          {canPay && payment?.type === "stripe" && (
            <div className="flex flex-col items-center gap-8 text-center">
              <h3 className="font-bold text-2xl tracking-tight">
                {t("waitingForPayment", "Waiting For Payment")}
              </h3>
              <p className="flex items-center font-bold text-3xl">
                {countdownDisplay}
              </p>
              {payment.stripe && <StripePayment {...payment.stripe} />}
              {/* <div className='flex gap-4'>
                <Button asChild>
                  <Link to='/subscribe'>{t('productList', 'Product List')}</Link>
                </Button>
                <Button asChild variant='outline'>
                  <Link to='/order'>{t('orderList', 'Order List')}</Link>
                </Button>
              </div> */}
            </div>
          )}

          {data?.status && [3, 4].includes(data?.status) && (
            <div className="flex flex-col items-center gap-8 text-center">
              <h3 className="font-bold text-2xl tracking-tight">
                {t("orderClosed", "Order Closed")}
              </h3>
              <Icon className="text-7xl text-red-500" icon="mdi:cancel" />
              <div className="flex gap-4">
                <Button asChild>
                  <Link to="/subscribe">
                    {t("productList", "Product List")}
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/order">{t("orderList", "Order List")}</Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
