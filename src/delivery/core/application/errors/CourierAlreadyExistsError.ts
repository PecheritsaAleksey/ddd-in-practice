export class CourierAlreadyExistsError extends Error {
  constructor() {
    super('Courier already exists');
    this.name = 'CourierAlreadyExistsError';
  }
}
