export class CartReservationDto {
  cartSessionKey?: string;
  items?: Array<{ variantId?: string; quantity?: number }>;
}

export class CreateOrderDto {
  idempotencyKey?: string;
  cartSessionKey?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  deliveryMethod?: string;
  deliveryVehicle?: string;
  deliveryAddress?: string;
  billingAddress?: string;
  pickupStoreId?: string;
  promoCode?: string;
  cashOnDelivery?: boolean;
  notificationChannels?: { email?: boolean; sms?: boolean; whatsapp?: boolean };
  items?: Array<{ variantId?: string; quantity?: number }>;
}
