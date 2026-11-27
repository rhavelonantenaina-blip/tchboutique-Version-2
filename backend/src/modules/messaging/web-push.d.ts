declare module 'web-push' {
  export interface VapidKeys {
    publicKey: string;
    privateKey: string;
  }
  export interface PushSubscriptionJSON {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }
  export interface RequestDetails {
    endpoint: string;
    headers: Record<string, string>;
    body: string | ArrayBuffer;
  }
  export interface VapidDetails {
    subject: string;
    publicKey: string;
    privateKey: string;
  }
  export interface GenerateRequestDetailsOptions {
    vapidDetails: VapidDetails;
    TTL?: number;
    contentEncoding?: string;
    headers?: Record<string, string>;
  }
  export function generateVAPIDKeys(): VapidKeys;
  export function generateRequestDetails(
    subscription: PushSubscriptionJSON,
    payload: string | Buffer,
    options: GenerateRequestDetailsOptions,
  ): RequestDetails;
  export class WebPushError extends Error {
    statusCode?: number;
    headers?: Record<string, string>;
    body?: string;
  }
}
