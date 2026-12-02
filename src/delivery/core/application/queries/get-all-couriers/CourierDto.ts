export interface CourierDto {
  id: string;
  name: string;
  location: {
    x: number;
    y: number;
  };
}
