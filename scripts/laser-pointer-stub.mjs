/** Test-only stand-in so engine tests can import the render graph without the canvas package. */
export class LaserPointer {
  options = { keepHead: true };
  addPoint() {}
  close() {}
  getStrokeOutline() {
    return [];
  }
}
