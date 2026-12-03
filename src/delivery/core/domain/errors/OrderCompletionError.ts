export class OrderCompletionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderCompletionError';
  }
}
