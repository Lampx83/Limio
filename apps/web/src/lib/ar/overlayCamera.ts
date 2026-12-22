import { Matrix4, Vector3 } from "three";

/** Người xem luôn thấy mô hình từ trên xuống chừng này: nhìn thẳng tranh thì mô hình tựa vào tranh, nhìn chếch (sách nằm trên bàn) thì nó đứng dậy. */
const LOOK_DOWN = (28 * Math.PI) / 180;
/** Phần bề ngang tranh mà mô hình chiếm. */
const FILL = 0.75;

/**
 * Máy ảnh để vẽ mô hình đứng đúng trên bức tranh camera đang thấy. Mô hình giữ nguyên đơn vị của nó (đèn và bóng không phải
 * tính lại theo cỡ tranh): độ phóng nằm trong ma trận chiếu, ma trận nhìn chỉ xoay và dời.
 *
 * `world`, `projection`: ma trận 4×4 xếp theo cột của mind-ar (gốc ở góc dưới-trái tranh, y đi lên, z về phía người xem).
 * `halfWidth`, `center`: nửa bề ngang và tâm đáy của mô hình, theo đơn vị của mô hình.
 */
export function overlayCamera(
  world: ArrayLike<number>,
  projection: ArrayLike<number>,
  markerWidth: number,
  markerHeight: number,
  halfWidth: number,
  center: readonly [number, number, number],
): { view: Matrix4; projection: Matrix4 } {
  const k = (markerWidth * FILL) / (2 * halfWidth);
  const marker = new Matrix4().fromArray(Array.from(world));
  // Chỗ đứng của người xem so với tâm tranh; y âm = nhìn từ mép dưới tranh.
  const eye = new Vector3().applyMatrix4(marker.clone().invert()).sub(new Vector3(markerWidth / 2, markerHeight / 2, 0));
  const lean = Math.min(Math.PI / 2, Math.max(0, LOOK_DOWN + Math.atan2(-eye.y, eye.z)));
  const view = new Matrix4()
    .makeScale(1 / k, 1 / k, 1 / k)
    .multiply(marker)
    .multiply(new Matrix4().makeTranslation(markerWidth / 2, markerHeight / 2, 0))
    .multiply(new Matrix4().makeScale(k, k, k))
    .multiply(new Matrix4().makeRotationX(lean))
    .multiply(new Matrix4().makeTranslation(-center[0], -center[1], -center[2]));
  return { view, projection: new Matrix4().fromArray(Array.from(projection)).multiply(new Matrix4().makeScale(k, k, k)) };
}
