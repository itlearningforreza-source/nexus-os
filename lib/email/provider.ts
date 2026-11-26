export interface OutboundEmail {
  to: string;
  from: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

export interface DeliveryResult {
  status: "provider_accepted" | "failed";
  providerMessageId?: string;
  error?: string;
}

export async function deliverEmail(message: OutboundEmail): Promise<DeliveryResult> {
  const provider = process.env.EMAIL_PROVIDER;
  if (provider !== "resend" || !process.env.EMAIL_API_KEY) {
    return { status: "failed", error: "Email provider is not configured" };
  }
  const from = process.env.EMAIL_FROM || message.from;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.EMAIL_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": message.idempotencyKey,
    },
    body: JSON.stringify({
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = typeof payload?.message === "string" ? payload.message : `Provider rejected the message (${response.status})`;
    return { status: "failed", error };
  }
  return { status: "provider_accepted", providerMessageId: String(payload?.id || "") };
}
