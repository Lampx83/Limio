import type { Group } from "three";

/** Một mô hình 3D đã dựng: gắn `root` vào cảnh, gọi `update` mỗi khung hình (giây), `act` khi người xem bấm. */
export interface IdiomModel {
  root: Group;
  update(t: number, dt: number): void;
  act(): void;
}
export function couchPotato(): IdiomModel;
export function pieceOfCake(): IdiomModel;
export function hitTheNail(): IdiomModel;
export function spilledMilk(): IdiomModel;
