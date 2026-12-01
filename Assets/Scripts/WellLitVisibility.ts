// WellLitVisibility — pure static camera-frustum visibility helpers.
// Owns: point / bounds in-view tests against a Camera (in-front test + screen-space bounds).
// Inputs: none (not a component).
// Must not: hold state, touch the scene, or import sibling scripts. Fails open (returns true)
// on a null camera or any exception so callers never hide content because of a helper error.

export class WellLitVisibility {
  static isPointInFrustum(camera: Camera, worldPos: vec3, marginNdc: number = 0): boolean {
    if (!camera || isNull(camera) || !worldPos) {
      return true;
    }
    try {
      const inv = camera.getSceneObject().getTransform().getInvertedWorldTransform();
      const local = inv.multiplyPoint(worldPos);
      // Camera looks down its local -Z; the point must be in front of it.
      if (local.z >= -0.01) {
        return false;
      }
      const s = camera.worldSpaceToScreenSpace(worldPos);
      const lo = -marginNdc;
      const hi = 1 + marginNdc;
      return s.x >= lo && s.x <= hi && s.y >= lo && s.y <= hi;
    } catch (e) {
      return true;
    }
  }

  static isAnyPointInView(camera: Camera, points: vec3[], marginNdc: number = 0): boolean {
    if (!camera || isNull(camera) || !points || points.length === 0) {
      return true;
    }
    for (let i = 0; i < points.length; i++) {
      if (WellLitVisibility.isPointInFrustum(camera, points[i], marginNdc)) {
        return true;
      }
    }
    return false;
  }

  static isBoundsInView(camera: Camera, corners: vec3[], marginNdc: number = 0): boolean {
    return WellLitVisibility.isAnyPointInView(camera, corners, marginNdc);
  }
}
