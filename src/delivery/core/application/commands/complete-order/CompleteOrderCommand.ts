export class CompleteOrderCommand {
  constructor(
    public readonly courierId: string,
    public readonly orderId: string,
  ) {}
}
