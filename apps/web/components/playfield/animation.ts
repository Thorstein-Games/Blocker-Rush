import type { PieceState } from "../gameTypes";

export type Pose = {
  x: number;
  y: number;
  cell: number;
  step: number;
  lift: number;
  rotation: number;
  flip: number;
};

type Location = "tray" | "board" | "hand";
type Tween = { start: number; from: Pose };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (elapsed: number, duration: number) =>
  1 - Math.pow(1 - Math.min(1, Math.max(0, elapsed) / duration), 3);

// Only transitions between surfaces are interpolated. Once lifted the
// translation tracks the latest pointer exactly, even during a turn.
export class PieceMotion {
  private location?: Location;
  private orientation?: PieceState;
  private travel?: Tween;
  private turn?: Tween;
  private pose?: Pose;

  get animating() {
    return !!(this.travel || this.turn);
  }

  sample(
    location: Location,
    target: Omit<Pose, "rotation" | "flip">,
    state: PieceState,
    now: number,
    reduced: boolean,
  ): Pose {
    if (reduced) {
      this.travel = this.turn = undefined;
    } else if (this.pose && this.orientation) {
      if (location !== this.location) {
        this.travel = { start: now, from: this.pose };
      }
      if (
        state.rotation !== this.orientation.rotation ||
        state.flipped !== this.orientation.flipped
      ) {
        this.turn = { start: now, from: this.pose };
      }
    }
    this.location = location;
    this.orientation = state;
    const pose = { ...target, rotation: state.rotation, flip: Number(state.flipped) };
    if (this.travel) {
      const { from, start } = this.travel;
      const t = ease(now - start, 100);
      for (const key of ["x", "y", "cell", "step", "lift"] as const) {
        pose[key] = lerp(from[key], target[key], t);
      }
      if (t === 1) this.travel = undefined;
    }
    if (this.turn) {
      const { from, start } = this.turn;
      const t = ease(now - start, 150);
      const delta = state.rotation - from.rotation;
      pose.rotation = from.rotation + (delta - 4 * Math.round(delta / 4)) * t;
      pose.flip = lerp(from.flip, Number(state.flipped), t);
      if (t === 1) this.turn = undefined;
    }
    this.pose = pose;
    return pose;
  }
}
