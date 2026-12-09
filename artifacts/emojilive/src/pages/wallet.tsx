import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import {
  ArrowDownLeft, ArrowUpRight, Bot, Coins, Gift, ShieldAlert, WalletCards,
} from "lucide-react";
import {
  getGetDemoWalletQueryKey, useCreateDemoAccount, useGetDemoWallet,
  getGetTelegramBotStatusQueryKey, useGetTelegramBotStatus,
  useRequestDemoPayout, useTopUpDemoCoins, type DemoWallet,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import { PageTitle, Shell } from "@/components/shell";
import { SourceBadge } from "@/components/bits";

const accountSchema = z.object({
  handle: z.string().trim().regex(/^[A-Za-z0-9_.]{1,24}$/, "Use 1–24 letters, numbers, dots, or underscores. Don't include @."),
});

type AccountValues = z.infer<typeof accountSchema>;

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}

function saveWallet(queryClient: ReturnType<typeof useQueryClient>, wallet: DemoWallet) {
  queryClient.setQueryData(getGetDemoWalletQueryKey(), wallet);
}

export default function WalletPage() {
  const queryClient = useQueryClient();
  const walletQuery = useGetDemoWallet({
    query: { queryKey: getGetDemoWalletQueryKey(), refetchInterval: 4000 },
  });
  const telegramStatus = useGetTelegramBotStatus({
    query: { queryKey: getGetTelegramBotStatusQueryKey(), refetchInterval: 5000 },
  });
  const wallet = walletQuery.data;
  const createAccount = useCreateDemoAccount({
    mutation: { onSuccess: (result) => saveWallet(queryClient, result) },
  });
  const topUp = useTopUpDemoCoins({
    mutation: { onSuccess: (result) => saveWallet(queryClient, result) },
  });
  const payout = useRequestDemoPayout({
    mutation: { onSuccess: (result) => saveWallet(queryClient, result) },
  });
  const [payoutAmount, setPayoutAmount] = useState(100);
  const [actionError, setActionError] = useState("");
  const form = useForm<AccountValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: { handle: "" },
  });

  const submitAccount = async (values: AccountValues) => {
    setActionError("");
    try {
      await createAccount.mutateAsync({ data: { handle: values.handle } });
    } catch (error) {
      setActionError(errorText(error));
    }
  };

  const addDemoCoins = async () => {
    setActionError("");
    try {
      await topUp.mutateAsync({ data: { packId: "demo-1000" } });
    } catch (error) {
      setActionError(errorText(error));
    }
  };

  const simulatePayout = async () => {
    setActionError("");
    try {
      await payout.mutateAsync({ data: { amount: payoutAmount } });
    } catch (error) {
      setActionError(errorText(error));
    }
  };

  const registered = wallet?.registered === true;
  const busy = createAccount.isPending || topUp.isPending || payout.isPending;

  return (
    <Shell>
      <div className="space-y-6 pb-8">
      <PageTitle kicker="Demo wallet" title="Credits & gifts">
        Try comment-triggered gifts with sample credits. No payments or cash withdrawals are connected.
      </PageTitle>

      <div className="sticker flex items-start gap-3 bg-amber-200/70 p-4 md:p-5" role="note">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-bold">Demo only — no real money</p>
          <p className="mt-1 text-sm">This is a demo: no real money is accepted or sent. Deposited demo coins cannot be withdrawn; gift-earned demo coins are the only balance eligible for a simulated withdrawal. Demo handles are not verified as TikTok accounts.</p>
        </div>
      </div>

      {walletQuery.isLoading ? (
        <div className="sticker animate-pulse p-6 text-sm text-muted-foreground">Loading your demo wallet…</div>
      ) : !wallet ? (
        <div className="sticker p-6">
          <p className="font-bold">Wallet unavailable</p>
          <p className="mt-1 text-sm text-muted-foreground">{errorText(walletQuery.error)}</p>
          <Button className="mt-4" variant="outline" onClick={() => walletQuery.refetch()}>Try again</Button>
        </div>
      ) : !registered ? (
        <section className="sticker grid gap-5 p-5 md:grid-cols-[1fr_0.8fr] md:items-center md:p-7">
          <div>
            <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border-2 border-foreground bg-primary text-primary-foreground">
              <WalletCards className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-extrabold">Create a demo profile</h2>
            <p className="mt-2 text-sm text-muted-foreground">Choose a TikTok-style handle for testing. It is only a label—EmojiLive does not sign in to TikTok or verify that you own it.</p>
            <p className="mt-3 text-sm font-semibold">You’ll start with 1,000 free demo coins.</p>
          </div>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(submitAccount)} className="space-y-4">
              <FormField
                control={form.control}
                name="handle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Demo handle</FormLabel>
                    <FormControl>
                      <Input autoComplete="off" maxLength={24} placeholder="yourname" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {actionError && <p role="alert" className="text-sm font-semibold text-destructive">{actionError}</p>}
              <Button type="submit" disabled={busy} className="w-full">
                {createAccount.isPending ? "Creating…" : "Create demo profile"}
              </Button>
            </form>
          </Form>
        </section>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
            <div className="sticker bg-primary/10 p-5 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Demo balance</p>
                <SourceBadge source="demo" />
              </div>
              <div className="mt-4 flex items-end gap-3">
                <p className="text-5xl font-extrabold tabular-nums">{wallet.balance.toLocaleString()}</p>
                <p className="pb-1 font-bold">demo coins</p>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Demo profile: <span className="font-semibold text-foreground">@{wallet.handle}</span> · unverified</p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border-2 border-foreground/15 bg-background p-3">
                  <p className="text-xs font-semibold text-muted-foreground">Deposit balance</p>
                  <p className="mt-1 text-xl font-extrabold tabular-nums">{wallet.depositBalance.toLocaleString()}</p>
                  <p className="text-[11px] text-muted-foreground">Not withdrawable</p>
                </div>
                <div className="rounded-xl border-2 border-foreground/15 bg-background p-3">
                  <p className="text-xs font-semibold text-muted-foreground">Gift earnings</p>
                  <p className="mt-1 text-xl font-extrabold tabular-nums">{wallet.giftBalance.toLocaleString()}</p>
                  <p className="text-[11px] text-muted-foreground">Demo withdrawals only</p>
                </div>
              </div>
              <Button className="mt-5" variant="outline" onClick={addDemoCoins} disabled={busy}>
                <Coins className="mr-2 h-4 w-4" />{topUp.isPending ? "Adding…" : "Add 1,000 free demo deposit coins"}
              </Button>
            </div>

            <div className="sticker p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-extrabold"><Gift className="h-5 w-5 text-primary" />Send a demo gift in LIVE chat</h2>
              <p className="mt-2 text-sm text-muted-foreground">The viewer and streamer both need demo profiles matching their chat handles. The streamer’s handle must match the username connected in Studio.</p>
              <div className="mt-4 space-y-2">
                {[
                  ["!gift rose", "🌹", 10],
                  ["!gift heart", "❤️", 20],
                  ["!gift clap", "👏", 25],
                  ["!gift kiss", "💋", 30],
                ].map(([command, emoji, price]) => (
                  <div key={command} className="flex items-center justify-between rounded-xl border-2 border-foreground/15 bg-background px-3 py-2 text-sm">
                    <code className="font-bold">{command}</code>
                    <span>{emoji} <span className="ml-1 font-mono text-xs text-muted-foreground">{price} demo coins</span></span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">The animation appears on EmojiLive Stage and is marked DEMO. A matching demo profile and enough balance are required.</p>
            </div>
          </section>

          <section className="sticker p-5 md:p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-xl font-extrabold">Simulate a gift-earnings withdrawal</h2>
                <p className="mt-1 text-sm text-muted-foreground">Only gift-earned demo coins can be withdrawn. Deposited demo coins are excluded. This records a simulation only; no money is sent.</p>
              </div>
              <div className="flex items-end gap-3">
                <label className="grid gap-1 text-xs font-semibold">
                  Demo coins
                  <Input
                    type="number"
                    min={1}
                    max={Math.min(wallet.giftBalance, 10000)}
                    value={payoutAmount}
                    onChange={(event) => setPayoutAmount(Math.max(1, Number(event.target.value) || 1))}
                    className="w-32"
                  />
                </label>
                <Button onClick={simulatePayout} disabled={busy || payoutAmount > wallet.giftBalance || wallet.giftBalance < 1}>
                  {payout.isPending ? "Recording…" : "Simulate request"}
                </Button>
              </div>
            </div>
            {actionError && <p role="alert" className="mt-4 text-sm font-semibold text-destructive">{actionError}</p>}
          </section>

          <section className="sticker p-5 md:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold">Demo activity</h2>
                <p className="mt-1 text-xs text-muted-foreground">The ledger is for testing only.</p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{wallet.transactions.length} recent</span>
            </div>
            {wallet.transactions.length ? (
              <div className="divide-y divide-foreground/10">
                {wallet.transactions.map((transaction) => {
                  const label = transaction.kind === "topup"
                    ? "Free demo coins"
                    : transaction.kind === "gift"
                      ? `Demo gift${transaction.giftId ? ` · ${transaction.giftId}` : ""}`
                      : "Simulated payout request";
                  const incoming = transaction.direction === "in";
                  return (
                    <div key={transaction.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted">
                          {incoming ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold">{label}</p>
                          <p className="text-xs text-muted-foreground">
                            {transaction.counterpartyHandle ? `@${transaction.counterpartyHandle} · ` : ""}
                            {formatDistanceToNowStrict(new Date(transaction.createdAt), { addSuffix: true })}
                          </p>
                        </div>
                      </div>
                      <p className={`shrink-0 font-mono text-sm font-bold ${incoming ? "text-emerald-700" : "text-foreground"}`}>
                        {incoming ? "+" : "−"}{transaction.amount.toLocaleString()}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : <p className="rounded-xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">No demo activity yet.</p>}
          </section>
        </>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <div className="sticker p-5">
          <h2 className="font-extrabold">TikTok sign-in</h2>
          <p className="mt-1 text-sm text-muted-foreground">Not connected. Your current demo handle is not a TikTok login. TikTok developer approval is needed before real TikTok sign-in can be added.</p>
        </div>
        <div className="sticker p-5">
          <h2 className="flex items-center gap-2 font-extrabold"><Bot className="h-4 w-4" />Telegram demo wallet</h2>
          {telegramStatus.data?.state === "polling" && telegramStatus.data.username ? (
            <a
              className="mt-2 inline-flex rounded-full border-2 border-foreground bg-primary px-3 py-1.5 text-sm font-bold text-primary-foreground"
              href={`https://t.me/${telegramStatus.data.username}`}
              target="_blank"
              rel="noreferrer"
            >
              Open @{telegramStatus.data.username}
            </a>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              {telegramStatus.data?.message ?? (telegramStatus.isLoading ? "Checking bot status…" : "Telegram status is unavailable.")}
            </p>
          )}
          <p className="mt-2 text-sm text-muted-foreground">Open the bot and send /start, then Register. It asks you to share your own Telegram contact and enter a TikTok handle; the handle is not verified by TikTok. Deposit and Withdraw are disabled until a payment provider is connected. For simulations, create a demo profile here, then use Demo wallet, Demo deposit, or Demo withdrawal in Telegram.</p>
        </div>
      </section>
      </div>
    </Shell>
  );
}
