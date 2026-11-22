import { Controller, Headers, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PaymentWebhookService, type WebhookProvider } from './payment-webhook.service.ts';

const VALID_PROVIDERS = new Set<WebhookProvider>(['mvola', 'orange_money', 'airtel_money', 'card']);

@Controller('api/v1/webhooks/payments')
export class PaymentWebhookController {
  constructor(@Inject(PaymentWebhookService) private readonly webhookService: PaymentWebhookService) {}

  @Post(':provider')
  receive(
    @Req() request: Request,
    @Res() response: Response,
    @Headers() headers: Record<string, string | undefined>,
  ): void {
    const provider = String((request.params as Record<string, string>).provider ?? '').toLowerCase();
    if (!VALID_PROVIDERS.has(provider as WebhookProvider)) {
      response.status(404).json({ error: 'Fournisseur de paiement inconnu.' });
      return;
    }

    // Express raw body verification: NestJS is configured with bodyParser: false,
    // but express.json() is applied under /api/v1. The raw bytes are stored on
    // the request object during parsing (verify callback captures the buffer).
    const rawBody = this.getRawBody(request);
    if (rawBody === undefined) {
      response.status(400).json({ error: 'Corps webhook brut manquant.' });
      return;
    }
    const result = this.webhookService.handle(provider as WebhookProvider, rawBody, headers);
    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(result.status).json({
      received: true,
      accepted: result.accepted,
      deduplicated: result.deduplicated,
      orderId: result.order.id,
      paymentStatus: result.order.paymentStatus,
      ...(result.payment ? { paymentId: result.payment.id } : {}),
    });
  }

  private getRawBody(request: Request): string | undefined {
    // Check if rawBody was captured by express.json({ verify: (req, _res, buf) => { req.rawBody = buf.toString(); } })
    const rawBody = (request as unknown as { rawBody?: string }).rawBody;
    return rawBody;
  }
}
