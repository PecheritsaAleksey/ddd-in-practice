export class NoCreatedOrderError extends Error {
  constructor() {
    super('No created order is available for assignment');
    this.name = 'NoCreatedOrderError';
  }
}
