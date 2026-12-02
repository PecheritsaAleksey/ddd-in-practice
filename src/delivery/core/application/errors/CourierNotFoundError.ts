export class CourierNotFoundError extends Error {
  constructor(courierId: string) {
    super(`Courier not found: ${courierId}`);
    this.name = 'CourierNotFoundError';
  }
}
