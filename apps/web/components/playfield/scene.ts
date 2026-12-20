import {
  Color,
  Float32BufferAttribute,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
  type CanvasTexture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  PIECES,
  type BoardState,
  type PieceId,
  type PieceTransform,
} from "@blocker-rush/shared";
import type { DragGhost, PieceState } from "../gameTypes";
import type { DragFrame } from "../usePieceDrag";
import type { BoardMetrics } from "../dragGeometry";
import {
  getPieceVisualCenterLocal,
  getPieceVisualCenterPx,
  getTransformFor,
} from "../pieceGeometry";
import { PIECE_COLORS } from "../pieceColors";
import { PieceMotion, type Pose } from "./animation";
import { outlineMap, paintBlocker, paintShadow, paintWell, texture } from "./materials";

export type PlayfieldState = {
  board: BoardState;
  pieceStates: Record<PieceId, PieceState>;
  outline: (DragGhost & { pieceId: PieceId; transform: PieceTransform }) | null;
  solved: boolean;
  puzzleId: string;
};

export type Slot = Pick<Pose, "x" | "y" | "cell" | "step">;
export type Layout = { grid: BoardMetrics; slots: Map<PieceId, Slot> };

const shapes = PIECES.map(({ id, cells }) => ({
  id,
  cells,
  center: getPieceVisualCenterLocal(cells),
  color: new Color(PIECE_COLORS[id]),
  orientations: Array.from({ length: 8 }, (_, i) => {
    const transform = getTransformFor(id, i % 4, i >= 4);
    return { transform, center: getPieceVisualCenterLocal(transform.cells) };
  }),
}));

export function createScene(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const world = new Scene();
  // World units equal CSS pixels, positive Y points up.
  const camera = new OrthographicCamera(0, 1, 0, -1, 1, 1000);
  camera.position.z = 500;
  const key = new DirectionalLight(0xfff9ee, 2.25);
  key.position.set(-3, 4, 5);
  world.add(key, new HemisphereLight(0xf5faff, 0x919abe, 1.7));
  const plane = new PlaneGeometry();
  const cube = new RoundedBoxGeometry(1, 1, 0.28, 1, 0.125);
  // A slight top-to-bottom glaze keeps the bevel readable on 16 px tray tiles.
  const vertices = cube.getAttribute("position");
  const tints = [];
  for (let i = 0; i < vertices.count; i++) {
    const light = 1 + vertices.getY(i) * 0.56 - vertices.getX(i) * 0.22;
    tints.push(light, light, light);
  }
  cube.setAttribute("color", new Float32BufferAttribute(tints, 3));
  const batches: InstancedMesh<
    typeof plane | typeof cube,
    MeshBasicMaterial | MeshLambertMaterial
  >[] = [];
  function batch(
    geometry: typeof plane | typeof cube,
    material: MeshBasicMaterial | MeshLambertMaterial,
    order: number,
  ) {
    const mesh = new InstancedMesh(geometry, material, 64);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.count = 0;
    batches.push(mesh);
    world.add(mesh);
    return mesh;
  }

  const wellMap = texture(() => {});
  const flat = (map: CanvasTexture, order: number, opacity = 1) =>
    batch(
      plane,
      new MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }),
      order,
    );
  const blocks = (order: number, opacity = 1) =>
    batch(
      cube,
      new MeshLambertMaterial({
        vertexColors: true,
        transparent: true,
        opacity,
        depthWrite: true,
      }),
      order,
    );
  const wells = flat(wellMap, 0);
  const blockers = flat(texture(paintBlocker), 1);
  const shadows = flat(texture(paintShadow), 2, 0.42);
  const resting = blocks(3);
  const dimmed = blocks(3, 0.35);
  // Draw the landing outline over the lifted mesh. It must remain legible
  // even when the pointer is exactly centered on the snapped position.
  const dashed = flat(outlineMap("hint"), 6);
  const solid = flat(outlineMap("valid"), 6);
  const invalid = flat(outlineMap("invalid"), 6);
  const held = blocks(5, 0.85);
  const motion = new Map<PieceId, PieceMotion>();
  const transform = new Matrix4();
  const local = new Matrix4();
  const shade = new Color();
  let previous: PlayfieldState | undefined;
  let sweep = -Infinity;

  function tile(
    mesh: typeof wells,
    x: number,
    y: number,
    z: number,
    size: number,
    color?: Color,
  ) {
    transform.makeScale(size, size, 1).setPosition(x, -y, z);
    if (color) mesh.setColorAt(mesh.count, color);
    mesh.setMatrixAt(mesh.count++, transform);
  }

  function resize() {
    const { innerWidth: width, innerHeight: height } = window;
    // Cap the pixel budget on high-density phones and wide displays.
    const dpr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2200000 / (width * height)));
    renderer.setDrawingBufferSize(width, height, dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    camera.right = width;
    camera.bottom = -height;
    camera.updateProjectionMatrix();
  }
  function theme(styles: CSSStyleDeclaration) {
    paintWell(wellMap.image.getContext("2d")!, styles);
    wellMap.needsUpdate = true;
  }

  function paint(
    state: PlayfieldState,
    { grid, slots }: Layout,
    drag: DragFrame | null,
    time: number,
    reduced: boolean,
  ) {
    if (previous?.puzzleId !== state.puzzleId) {
      motion.clear();
      sweep = -Infinity;
    } else if (state.solved && !previous.solved) sweep = time;
    previous = state;
    for (const mesh of batches) mesh.count = 0;
    const { board, pieceStates, solved } = state;
    const { rect, cell, step } = grid;
    const pulse = solved && !reduced && time - sweep < 1300;
    let animating = pulse;

    const atX = (x: number) => rect.left + x * step + cell / 2;
    const atY = (y: number) => rect.top + y * step + cell / 2;
    board.cells.forEach((value, i) => {
      const x = atX(i % board.size.cols);
      const y = atY(Math.floor(i / board.size.cols));
      tile(value === "blocker" ? blockers : wells, x, y, -20, cell);
    });

    const preview = drag ?? state.outline;
    if (preview) {
      const { origin, transform: shape, valid } = preview;
      for (const part of shape.cells) {
        const x = origin.x + part.x,
          y = origin.y + part.y;
        if (x < 0 || x >= board.size.cols || y < 0 || y >= board.size.rows) continue;
        const outline = !valid ? invalid : drag ? solid : dashed;
        const tint =
          outline === dashed ? shade.set(PIECE_COLORS[preview.pieceId]) : undefined;
        tile(outline, atX(x), atY(y), 360, cell, tint);
      }
    }

    for (const shape of shapes) {
      const { id, center, cells, color } = shape;
      const slot = slots.get(id);
      const placement = board.placements[id];
      const inHand = drag?.pieceId === id;
      const orientation = inHand ? drag.orientation : pieceStates[id];
      const oriented =
        shape.orientations[orientation.rotation + (orientation.flipped ? 4 : 0)]!;
      const half = getPieceVisualCenterPx(oriented.center, grid);
      const target = inHand
        ? { ...drag.center, cell, step, lift: 1 }
        : placement
          ? {
              x: rect.left + placement.origin.x * step + half.x,
              y: rect.top + placement.origin.y * step + half.y,
              cell,
              step,
              lift: 0,
            }
          : slot && { ...slot, lift: 0 };
      if (!target) continue;
      const tween = motion.get(id) ?? new PieceMotion();
      motion.set(id, tween);
      const pose = tween.sample(
        inHand ? "hand" : placement ? "board" : "tray",
        target,
        orientation,
        time,
        reduced,
      );
      animating ||= tween.animating;
      const moving = inHand || pose.lift > 0;
      const mesh = moving ? held : resting;
      const z = moving ? 30 + 150 * pose.lift : 0;
      const angle = (pose.rotation * Math.PI) / 2;
      const flip = pose.flip * Math.PI;
      for (const part of cells) {
        const x = part.x + 0.5 - center.x;
        const y = center.y - part.y - 0.5;
        transform
          .makeRotationZ(angle)
          .multiply(local.makeRotationY(flip))
          .setPosition(pose.x, -pose.y, z)
          .multiply(local.makeTranslation(x * pose.step, y * pose.step, 0))
          .multiply(local.makeScale(pose.cell, pose.cell, pose.cell));
        const px = transform.elements[12],
          py = -transform.elements[13];
        shade.copy(color);
        if (pulse) {
          const delay = Math.round((py - atY(0)) / step) * 80;
          const phase = Math.max(0, Math.min(1, (time - sweep - delay) / 900));
          shade.multiplyScalar(1 + Math.sin(phase * Math.PI) * 0.8);
        }
        mesh.setColorAt(mesh.count, shade);
        mesh.setMatrixAt(mesh.count++, transform);
        tile(
          shadows,
          px + pose.lift * 3,
          py + pose.cell * 0.04 + pose.lift * 7,
          -12,
          pose.cell * (1.25 + pose.lift * 0.16),
        );
      }
      if (placement && slot && !inHand) {
        const middle = oriented.center;
        for (const part of oriented.transform.cells) {
          const x = slot.x + (part.x + 0.5 - middle.x) * slot.step;
          const y = slot.y + (part.y + 0.5 - middle.y) * slot.step;
          transform.makeScale(slot.cell, slot.cell, slot.cell).setPosition(x, -y, 0);
          dimmed.setColorAt(dimmed.count, color);
          dimmed.setMatrixAt(dimmed.count++, transform);
        }
      }
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    renderer.render(world, camera);
    return animating;
  }

  return {
    paint,
    resize,
    theme,
    dispose() {
      for (const mesh of batches) {
        mesh.dispose();
        mesh.material.map?.dispose();
        mesh.material.dispose();
      }
      plane.dispose();
      cube.dispose();
      renderer.dispose();
    },
  };
}
