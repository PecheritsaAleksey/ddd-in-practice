export class CreateOrderCommand {
  constructor(
    public readonly orderId: string,
    public readonly country: string,
    public readonly city: string,
    public readonly street: string,
    public readonly house: string,
    public readonly apartment: string,
    public readonly volume: number,
  ) {
    const addressFields = { country, city, street, house, apartment };

    for (const [name, value] of Object.entries(addressFields)) {
      if (typeof value !== 'string' || value.trim() === '') {
        throw new Error(`${name} is required`);
      }
    }
  }
}
