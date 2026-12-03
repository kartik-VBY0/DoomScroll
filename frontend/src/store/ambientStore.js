/**
 * Signal from the UI to the 3D background. The background reads `target` every frame
 * and eases towards it, so moving between reels makes the colors flow.
 */
export const ambient = { target: 0, pointerX: 0, pointerY: 0 };

export function nudgeAmbient(amount = 1) {
  ambient.target += amount;
}
