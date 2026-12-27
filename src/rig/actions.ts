import { type MotionId } from "./catalog";
import { Gear } from "./gear";
import {
  along,
  down,
  ease,
  plus,
  Pose,
  rad,
  sides,
  turn,
  v,
  X,
  Y,
  Z,
  type Point,
  type Side,
} from "./pose";
import { cardio } from "./cardio";
import type { Frame } from "./studio";
export type Action = {
  duration: number;
  frame: Frame;
  pose: (t: number) => void;
};
export function shot(
  height = 2.06,
  y = 0.948,
  z = 0,
  angle = 25,
  tilt = 7,
  width = 1.5,
  floor = 0,
): Frame {
  return { height, center: [0, y, z], angle, tilt, width, floor };
}
// The working phase is shorter than the controlled return. A brief dwell
// between them allows the joint path and apparatus to be inspected.
export function phase(t: number, peak = 0.43) {
  // Continuous reversals. Speed eases into the loaded part of the rep,
  // with a slower return and no stationary block of identical frames.
  const drive = t < peak;
  const u = drive ? t / peak : (1 - t) / (1 - peak);
  const ramp = u * u * (3 - 2 * u);
  const smooth = ramp * 0.64 + u * u * u * (10 + u * (-15 + 6 * u)) * 0.36;
  return smooth + (drive ? 0.068 : -0.028) * smooth * (1 - smooth);
}
export function action(id: MotionId, b: Pose, g: Gear): Action {
  function sequence(
    duration: number,
    frame: Frame,
    draw: (f: number, t: number) => void,
    peak = 0.43,
  ) {
    return { duration, frame, pose: (t: number) => draw(phase(t, peak), t) };
  }
  const feet = (spread = 0.15, z = 0, y = 0.08, aperture = 0) => {
    for (const s of sides)
      b.leg(s, v(s * spread, y, z), v(s * aperture, 0, 1), 0, aperture * 32);
  };
  const standing = (angle = 0, y = 0.935, z = 0) => {
    b.trunk(y, z, angle);
    feet();
  };
  const seated = (back = true, y = 0.558, pitch = back ? -6 : 0) => {
    b.trunk(y, 0, pitch, 0, -pitch * 0.48);
    feet(0.162, 0.457);
    g.seat(y, 0, back);
  };
  const relaxed = (s: Side, offset = 0, weight = false) => {
    const p = b.arm(
      s,
      plus(b.point("upper_arm", s), v(s * 0.088, -0.682, 0.107 + offset)),
      v(0.18 * s, 0, -1),
      v(0, 0, -s),
      weight ? 1 : 0.19,
    );
    if (weight) g.weight(p, Z);
  };
  function handles(a: Point, z: number, y: number) {
    for (const s of sides) g.bar(v(0.09 * s, y, z), Z, 0.165, 0.015, "rubber");
    g.bar(a, X, 0.19, 0.013);
  }
  function goblet() {
    const p = plus(
      b.point("neck"),
      turn(v(0, -0.102, 0.235), (b.bones.pelvis.rotation.x * 180) / Math.PI),
    );
    g.weight(p, Y);
    for (const s of sides)
      b.arm(s, plus(p, v(0.08 * s, 0.09, 0)), v(0.2 * s, -1, 0.1), v(0, 0, s));
  }
  function press(incline: number, dumbbells: boolean, triceps = false) {
    const pitch = incline - 90,
      hip = 0.565;
    return sequence(
      triceps ? 3.42 : incline ? 4.08 : dumbbells ? 3.82 : 4.22,
      shot(1.91, 0.748, -0.109, 53, 17, dumbbells ? 1.94 : 2.16),
      (f) => {
        b.trunk(hip, 0, pitch);
        feet(0.256, 0.437);
        const up = turn(Y, pitch);
        g.bench(
          plus(plus(v(0, hip, 0), up, 0.402), turn(Z, pitch), -0.154),
          1.115,
          incline,
          0.3,
        );
        g.bench(v(0, 0.408, 0.112), 0.324, 0, 0.33, false);
        if (!dumbbells)
          for (const s of sides) {
            g.rod(
              v(s * 0.498, 0.02, -0.695),
              v(s * 0.498, 1.325, -0.695),
              0.024,
              "iron",
            );
            g.rod(
              v(s * 0.498, 0.025, -0.775),
              v(s * 0.498, 0.025, -0.373),
              0.029,
              "iron",
            );
          }
        for (const s of sides) {
          b.lift(s, 2.2 * f, -2.4 + 6.3 * f * f);
          const shoulder = b.point("upper_arm", s);
          if (triceps) {
            const a = plus(shoulder, v(0.032 * s, 0.335, -0.045));
            const grip = plus(a, turn(v(0, 0.365, 0), -106 * (1 - f)));
            const axis = turn(v(0, 0, -s), -106 * (1 - f));
            const p = b.arm(s, grip, v(s * 0.08, 1, 1), axis);
            g.weight(p, axis);
          } else {
            const x = dumbbells ? 0.424 - 0.24 * f * (0.75 + 0.25 * f) : 0.405;
            const p = b.arm(
              s,
              v(
                s * x,
                shoulder.y + 0.219 + f * (dumbbells ? 0.48 : 0.455),
                shoulder.z + 0.187 - 0.177 * f - 0.023 * Math.sin(f * Math.PI),
              ),
              v(s, -0.37, 0.76),
              X,
            );
            if (dumbbells) g.weight(p);
            else if (s === 1) g.weight(v(0, p.y, p.z), X, true);
          }
        }
      },
      0.39,
    );
  }
  function shoulder(machine: boolean, arnold = false) {
    return sequence(
      arnold ? 4.34 : machine ? 3.72 : 3.96,
      shot(2.19, 1.003, 0.056, arnold ? -18 : 24, 6),
      (f) => {
        seated();
        for (const s of sides) {
          b.lift(
            s,
            4 + 18 * f * (0.74 + 0.26 * f),
            arnold ? 18 * (1 - f) : 4 + 4 * Math.sin(f * Math.PI),
          );
          const start = arnold
            ? v(0.188 * s, 1.185, 0.294)
            : v(0.459 * s, 1.256, 0.125);
          const grip = along(
            start,
            v(s * (machine ? 0.318 : 0.211), 1.837, -0.014),
            f,
          );
          grip.x += s * (machine ? 0.009 : 0.047) * Math.sin(f * Math.PI);
          grip.z += 0.033 * Math.sin(f * Math.PI);
          const axis = turn(
            X,
            arnold ? -s * 173 * (1 - ease(f)) : machine ? 0 : -s * (8 - 6 * f),
            Y,
          );
          const p = b.arm(
            s,
            grip,
            v(s * (arnold ? 0.19 + 0.81 * f : 1), -1, arnold ? 0.14 : -0.2),
            axis,
          );
          if (machine) {
            const pivot = v(s * 0.5, 1.238, -0.445);
            g.rod(v(pivot.x, 0.025, pivot.z), pivot, 0.033, "iron");
            g.rod(pivot, plus(p, X, s * 0.145), 0.023);
            g.bar(p, X, 0.28, 0.019, "rubber");
          } else g.weight(p, axis);
        }
      },
    );
  }
  function lateral(style: "cable" | "bench" | "standing") {
    const cable = style === "cable",
      sit = style === "bench";
    return sequence(
      cable ? 3.83 : sit ? 3.61 : 3.49,
      shot(sit ? 1.62 : 2.05, sit ? 0.762 : 0.94, 0, cable ? -11 : 15, 6, 2.22),
      (f) => {
        if (sit) seated(false);
        else standing();
        for (const s of sides) {
          if (cable && s === -1) {
            relaxed(s);
            continue;
          }
          b.lift(s, 3 + 11 * f * (0.57 + 0.43 * f), 2 + 4 * f);
          const dir = turn(down, s * (8 + 80 * f), Z).applyAxisAngle(
            Y,
            rad(-s * 10),
          );
          const grip = plus(
            plus(b.point("upper_arm", s), dir, 0.668),
            Z,
            0.099 + 0.014 * Math.sin(f * Math.PI),
          );
          // Let the forearm turn as the elbow leads in the scapular plane.
          const axis = turn(
            turn(v(0, 0, -s), s * (4 - 7 * f)),
            -s * (5 + 14 * f),
            Y,
          );
          const p = b.arm(s, grip, v(0.2 * s, 0.22, -1), axis);
          if (cable) {
            g.bar(p, axis, 0.146, 0.015, "rubber");
            const join = plus(p, v(-0.08, -0.048, 0.015));
            for (const sign of sides)
              g.rod(plus(p, axis, 0.068 * sign), join, 0.006);
            g.pulley(v(-0.61, 0.099, 0.338), join);
          } else g.weight(p, axis);
        }
      },
    );
  }
  function curl(type: "regular" | "hammer" | "ez") {
    return sequence(
      type === "ez" ? 3.71 : type === "hammer" ? 3.27 : 3.39,
      shot(2.04, 0.939, 0.047, type === "hammer" ? 47 : 21, 6),
      (f) => {
        standing();
        for (const s of sides) {
          const elbow = v(
            s * (type === "ez" ? 0.225 : 0.274),
            1.13 + 0.007 * f,
            0.012 + 0.022 * f * f,
          );
          const grip = plus(elbow, turn(v(0, -0.36, 0), -13 - 118 * f));
          if (type === "ez") {
            const p = b.arm(
              s,
              grip,
              v(s * 0.14, 0, -1),
              turn(v(-1), -s * 19, Y),
            );
            if (s === 1) {
              for (const sign of sides) {
                const mid = v(0, p.y, p.z);
                const path = [
                  v(0, 0, -0.026),
                  v(0.135 * sign, 0, -0.032),
                  v(0.316 * sign, 0, 0.032),
                  v(0.374 * sign, 0, -0.005),
                  v(0.578 * sign, 0, -0.005),
                ];
                for (let i = 1; i < path.length; i++)
                  g.rod(plus(mid, path[i - 1]), plus(mid, path[i]), 0.015);
                g.bar(plus(mid, X, 0.477 * sign), X, 0.048, 0.126, "rubber");
                g.bar(plus(mid, X, 0.507 * sign), X, 0.013, 0.048);
              }
            }
          } else {
            const axis =
              type === "hammer" ? turn(v(0, 0, -s), -13 - 118 * f) : v(-1);
            const p = b.arm(s, grip, v(s * 0.13, -0.14, -1), axis);
            g.weight(p, axis);
          }
        }
      },
    );
  }
  function rowing(fly: boolean) {
    return sequence(
      fly ? 3.75 : 4.06,
      shot(1.98, 0.854, 0.18, fly ? 148 : 127, 17, fly ? 2.27 : 1.87),
      (f) => {
        b.trunk(0.762, 0, 53, 0, -12);
        feet(0.241, -0.433);
        const chest = plus(v(0, 0.762), turn(Y, 53), 0.297);
        g.bench(plus(chest, turn(Z, 53), 0.157), 0.815, -37, 0.288);
        for (const s of sides) {
          b.lift(s, 0, 13 - 23 * f);
          const a = b.point("upper_arm", s);
          const offset = fly
            ? turn(v(0, -0.684, 0.064), s * (6 + 81 * f), Z)
            : along(v(0.063 * s, -0.69, 0), v(0.126 * s, -0.233, -0.237), f);
          const p = b.arm(
            s,
            plus(a, offset),
            fly ? v(s * 0.2, 0.24, -1) : v(0.46 * s, 0.8, -1),
            v(0, 0, -s),
          );
          g.weight(p, Z);
        }
      },
    );
  }
  function pallof(kneel: boolean, wide = false) {
    return sequence(
      kneel ? (wide ? 4.52 : 4.27) : 4.11,
      shot(
        kneel ? 1.62 : 2.06,
        kneel ? 0.744 : 0.95,
        0.13,
        35,
        9,
        wide ? 1.97 : 1.68,
      ),
      (f) => {
        if (kneel) {
          b.trunk(0.53);
          g.mat();
          b.leg(-1, v(-0.14, 0.076, -0.407), v(0, -1, 0.04), 169);
          b.leg(
            1,
            wide ? v(0.823, 0.08, 0) : v(0.157, 0.08, 0.471),
            wide ? v(1, 1, 0) : Z,
            0,
            wide ? 48 : 0,
          );
        } else {
          b.trunk(0.919);
          feet(0.252, 0, 0.08, 0.22);
        }
        const p = plus(b.point("chest"), v(0, 0.123, 0.205 + f * 0.455));
        for (const s of sides)
          b.arm(s, plus(p, X, s * 0.045), v(0.7 * s, -1, -0.27), X);
        g.bar(p, X, 0.205, 0.016, "rubber");
        g.pulley(v(-0.735, p.y, 0.359), plus(p, X, -0.09));
      },
    );
  }
  function reverse(machine: boolean) {
    return sequence(
      machine ? 3.7 : 4.02,
      shot(machine ? 1.7 : 2.08, machine ? 0.796 : 0.94, 0, 166, 9, 2.15),
      (f) => {
        if (machine) {
          seated(false);
          g.box(v(0, 0.973, 0.182), v(0.244, 0.31, 0.064));
          g.rod(v(0, 0.05, 0.8), v(0, 1.574, 0.8), 0.033, "iron");
        } else standing();
        for (const s of sides) {
          b.lift(s, 0, 10 - 17 * f);
          const offset = turn(
            v(0, -0.028, 0.69),
            s * ((machine ? -4 : -14) + f * (machine ? 91 : 102)),
            Y,
          );
          const p = b.arm(
            s,
            plus(b.point("upper_arm", s), offset),
            v(0.9 * s, -0.86, -0.85),
            v(0, -s, 0),
          );
          g.bar(p, Y, 0.244, 0.018, "rubber");
          if (machine) {
            const pivot = v(0.31 * s, 1.575, 0.54);
            g.rod(v(0, 1.575, 0.8), pivot, 0.03, "iron");
            g.rod(pivot, plus(p, Y, 0.11), 0.021);
          } else g.pulley(v(-s * 0.816, 1.44, 1.12), p);
        }
      },
    );
  }
  switch (id) {
    case "bench-press":
      return press(0, false);
    case "incline-bench-press":
      return press(30, false);
    case "flat-dumbbell-press":
      return press(0, true);
    case "incline-dumbbell-press":
      return press(30, true);
    case "lying-dumbbell-triceps-extension":
      return press(0, true, true);
    case "machine-shoulder-press":
      return shoulder(true);
    case "seated-dumbbell-shoulder-press":
      return shoulder(false);
    case "seated-arnold-press":
      return shoulder(false, true);
    case "lateral-raises":
      return lateral("standing");
    case "seated-dumbbell-lateral-raise":
      return lateral("bench");
    case "single-arm-cable-lateral-raise":
      return lateral("cable");
    case "hammer-curl":
      return curl("hammer");
    case "dumbbell-biceps-curl":
      return curl("regular");
    case "ez-bar-curl":
      return curl("ez");
    case "chest-supported-row":
      return rowing(false);
    case "rear-delt-fly":
      return rowing(true);
    case "machine-reverse-fly":
      return reverse(true);
    case "standing-cable-reverse-fly":
      return reverse(false);
    case "pallof-press":
      return pallof(false);
    case "half-kneeling-pallof-press":
      return pallof(true);
    case "half-kneeling-adductor-pallof-press":
      return pallof(true, true);
    case "rope-triceps-pushdown":
    case "overhead-triceps-extension": {
      const over = id === "overhead-triceps-extension";
      return sequence(
        over ? 3.98 : 3.36,
        shot(over ? 2.38 : 2.1, over ? 1.12 : 0.974, 0.032, over ? 65 : 44, 5),
        (f) => {
          if (over) {
            b.trunk(0.897, 0, 17, 0, -10);
            for (const s of sides) b.leg(s, v(0.178 * s, 0.08, 0.239 * s));
          } else standing(8);
          const joint = over ? v(0.19, 1.727, 0.287) : v(0.224, 1.128, 0.139);
          const p = over
            ? plus(joint, turn(v(0, 0.362, 0), -84 + 109 * f))
            : plus(joint, turn(v(0, -0.36, 0), -107 + 95 * f));
          const join = plus(
            v(0, p.y, p.z),
            over ? v(0, 0.058, -0.139) : v(0, 0.157, 0.05),
          );
          for (const s of sides) {
            if (over) b.lift(s, 14);
            const hand = v((0.097 + 0.096 * f) * s, p.y, p.z);
            const handle = turn(
              v(0, 0, -s),
              over ? -84 + 109 * f : -107 + 95 * f,
            );
            const grip = b.arm(
              s,
              hand,
              over ? v(s * 0.2, 1, 0.6) : v(s * 0.36, -0.2, -1),
              handle,
            );
            const end = plus(grip, handle, s * 0.065);
            g.rod(plus(grip, handle, -s * 0.056), end, 0.014, "rubber");
            g.rod(end, join, 0.012, "rubber");
            g.orb(plus(grip, handle, -s * 0.056), 0.025);
          }
          g.pulley(over ? v(0, 2.14, -0.619) : v(0, 2.113, 0.66), join);
        },
      );
    }
    case "dumbbell-row":
      return sequence(3.93, shot(1.69, 0.794, 0.182, 119, 12), (f) => {
        b.trunk(0.834, 0, 56, 0, -14);
        for (const s of sides) b.leg(s, v(s * 0.191, 0.08, -0.165 * s));
        g.bench(v(-0.252, 0.456, 0.471), 0.578, 0, 0.31);
        b.arm(
          -1,
          v(-0.246, 0.52415, 0.544),
          v(-1, 0, -1),
          X,
          0,
          v(0, -0.0046, 0.082),
        );
        b.lift(1, 0, 12 - 22 * f);
        const p = b.arm(
          1,
          v(0.29, 0.481 + f * 0.413, 0.481 - f * 0.318),
          v(0.28, 0.54, -1),
          v(0, 0, -1),
        );
        g.weight(p, Z);
      });
    case "seated-cable-row":
      return sequence(4.03, shot(1.67, 0.794, 0.386, 126, 13, 1.94), (f) => {
        b.trunk(0.482, 0, 4 - 8 * f);
        g.seat(0.482);
        for (const s of sides) {
          b.leg(s, v(0.157 * s, 0.226, 0.768), Y, -69);
          g.box(v(s * 0.16, 0.207, 0.84), v(0.22, 0.344, 0.045), -21, "iron");
          b.lift(s, 0, 11 - 21 * f);
        }
        const p = v(0, 0.891 - 0.107 * f, 0.706 - 0.518 * f);
        for (const s of sides) {
          const at = plus(p, X, 0.09 * s);
          b.arm(s, at, v(0.271 * s, -0.26, -1), v(0, -s, 0));
          g.bar(at, Y, 0.166, 0.015, "rubber");
          for (const sign of sides)
            g.rod(plus(at, Y, 0.078 * sign), plus(p, Z, 0.074), 0.009);
        }
        g.pulley(v(0, 0.379, 1.09), plus(p, Z, 0.075));
      });
    case "neutral-grip-lat-pulldown":
      return sequence(4.15, shot(2.19, 1.01, 0.076, 146, 6), (f) => {
        seated(false, 0.558, -9);
        g.pad(v(0, 0.688, 0.313));
        const p = v(0, 1.75 - 0.703 * f, 0.167);
        for (const s of sides) {
          b.lift(s, 16 - 19 * f, 4);
          b.arm(s, plus(p, X, 0.09 * s), v(0.39 * s, -1, -0.16), v(0, 0, s));
        }
        handles(plus(p, Y, 0.076), p.z, p.y);
        for (const s of sides)
          g.rod(
            plus(p, v(0.09 * s, 0, 0.071)),
            plus(p, v(0.09 * s, 0.076, 0)),
            0.014,
          );
        g.rod(plus(p, Y, 0.076), v(0, 2.082, 0.167), 0.006, "cable");
        g.rod(v(0, 2.082, 0.167), v(0, 2.082, 0.79), 0.041, "iron");
        g.rod(v(0, 0, 0.79), v(0, 2.082, 0.79), 0.041, "iron");
      });
    case "machine-assisted-pull-up":
      return sequence(4.39, shot(2.29, 1.409, 0, 157, 4, 1.71), (f) => {
        const y = 0.985 + 0.582 * f;
        b.trunk(y, 0, -5);
        g.pad(v(0, y - 0.52, -0.075), X, 0.526);
        g.rod(v(0, y - 0.531, -0.073), v(0, y - 0.531, 0.48), 0.032);
        for (const s of sides) {
          b.lift(s, 14 - 14 * f);
          b.leg(s, v(0.136 * s, y - 0.48, -0.421), down, 64);
          b.arm(s, v(0.369 * s, 2.193, 0.107), v(s, -0.27, -0.46), X);
          g.rod(
            v(s * 0.618, 0.02, 0.48),
            v(s * 0.618, 2.193, 0.48),
            0.038,
            "iron",
          );
          g.rod(
            v(s * 0.618, 2.193, 0.48),
            v(s * 0.618, 2.193, 0.107),
            0.034,
            "iron",
          );
        }
        g.bar(v(0, 2.193, 0.107));
        g.rod(v(0, 0.03, 0.48), v(0, 1.106, 0.48), 0.043, "iron");
      });
    case "push-ups":
    case "wall-push-up": {
      const wall = id === "wall-push-up";
      return sequence(
        wall ? 3.66 : 3.29,
        wall
          ? shot(2.085, 0.937, 0.336, 63, 9)
          : shot(1.286, 0.475, -0.119, 61, 19, 2.18),
        (f) => {
          const angle = wall ? 4 + 14 * f : 70 + 14 * f;
          const base = wall ? v(0, 0.08, 0) : v(0, 0.183, -0.89);
          const hip = plus(base, turn(Y, angle), 0.852);
          b.trunk(hip.y, hip.z, angle);
          if (wall) g.box(v(0, 0.956, 0.768), v(1.1, 1.912, 0.05), 0, "glass");
          else g.mat(-0.127);
          for (const s of sides) {
            b.leg(s, plus(base, X, 0.128 * s), turn(Z, angle), wall ? 0 : 78);
            b.lift(s, 0, 10 - 12 * f);
            b.arm(
              s,
              wall
                ? v(0.302 * s, 1.377, 0.71735)
                : v(0.318 * s, 0.02665, 0.528),
              v(s, wall ? -0.68 : 0.14, -1),
              X,
              0,
              wall ? v(0, 0.082, 0.0046) : v(0, -0.0046, 0.082),
            );
          }
        },
        0.52,
      );
    }
    default:
      return lower();
  }
  function lower(): Action {
    function squat(kind: "smith" | "goblet" | "chair" | "hack") {
      const hack = kind === "hack",
        smith = kind === "smith",
        chair = kind === "chair";
      return sequence(
        hack ? 4.55 : smith ? 4.21 : chair ? 4.35 : 4.12,
        shot(
          2.09,
          0.951,
          hack ? -0.121 : 0,
          chair ? 61 : hack ? 57 : 38,
          8,
          smith ? 1.91 : 1.62,
        ),
        (f) => {
          const pitch = hack
            ? -32
            : chair
              ? 6 + 29 * f
              : smith
                ? 4 + 14 * f
                : 3 + 23 * f;
          const slide = hack ? 0.286 * f : 0;
          const y = hack ? 0.876 - slide : 0.918 - (chair ? 0.39 : 0.415) * f;
          const z = hack
            ? -0.22 + slide
            : smith
              ? -0.035 - 0.133 * f
              : chair
                ? -0.355 * f
                : -0.245 * f;
          b.trunk(y, z, pitch, 0, -pitch * 0.56 + 1.5 * Math.sin(f * Math.PI));
          if (hack) {
            const axis = turn(Y, pitch);
            for (const s of sides) {
              b.leg(s, v(0.19 * s, 0.164, 0.17), v(0.18 * s, 0, 1), -18, 8);
              const p = plus(v(0.35 * s, 0.465, -0.075), axis, -0.34);
              g.rod(p, plus(p, axis, 1.63), 0.03, "iron");
              g.pad(
                plus(v(0.185 * s, y, z), axis, 0.597),
                turn(Z, pitch),
                0.282,
              );
              const hand = b.arm(
                s,
                plus(
                  plus(v(0.259 * s, y, z), axis, 0.453),
                  turn(Z, pitch),
                  0.24,
                ),
                v(0.4 * s, -1, -0.28),
              );
              g.bar(hand, X, 0.188, 0.016, "rubber");
              g.rod(
                plus(hand, X, -0.082 * s),
                plus(v(0.185 * s, y, z), axis, 0.597),
                0.016,
              );
            }
            g.box(v(0, 0.059, 0.195), v(0.711, 0.064, 0.482), -18, "iron");
            g.bench(
              plus(plus(v(0, y, z), axis, 0.253), turn(Z, pitch), -0.158),
              0.872,
              58,
              0.36,
              false,
            );
          } else feet(0.213, smith ? 0.099 : 0, 0.08, 0.25);
          if (smith) {
            const p = plus(b.point("neck"), turn(v(0, -0.041, -0.114), pitch));
            p.z = -0.119;
            g.weight(p, X, true);
            // A sliding bushing follows the bar on each fixed guide.
            g.box(v(0, 1.934, p.z), v(1.252, 0.072, 0.098), 0, "iron");
            g.box(v(0, 0.044, p.z - 0.382), v(1.22, 0.079, 0.068), 0, "iron");
            for (const s of sides) {
              const x = 0.56 * s;
              g.rod(v(x, 0.03, p.z), v(x, 1.917, p.z), 0.018);
              g.box(v(x, 0.039, p.z), v(0.085, 0.076, 0.984), 0, "iron");
              g.box(v(x, 0.985, p.z - 0.382), v(0.076, 1.88, 0.07), 0, "iron");
              g.box(v(x, 1.91, p.z - 0.185), v(0.082, 0.066, 0.466), 0, "iron");
              g.rod(
                v(x, 0.044, p.z - 0.449),
                v(x, 0.784, p.z - 0.119),
                0.028,
                "iron",
              );
              g.bar(v(x, p.y, p.z), Y, 0.139, 0.038, "pad");
              g.bar(v(x, p.y + 0.063, p.z), Y, 0.014, 0.039, "steel");
              g.bar(v(x, 0.83, p.z), Y, 0.052, 0.042, "trim");
              b.arm(s, plus(p, X, s * 0.412), v(s, -1, -0.48), X);
            }
          } else if (chair) {
            g.seat(0.544, -0.426, true);
            for (const s of sides)
              b.arm(
                s,
                plus(
                  b.point("upper_arm", s),
                  v(0.025 * s, -0.227 + 0.252 * f, 0.647),
                ),
                v(0.12 * s, -1, -0.25),
                X,
                0.08,
              );
          } else if (!hack) goblet();
        },
        0.536,
      );
    }
    function lunge(style: "split" | "reverse" | "elevated") {
      const elevated = style === "elevated",
        walk = style === "reverse";
      return sequence(
        walk ? 4.49 : elevated ? 4.25 : 3.87,
        shot(2.08, 0.958, -0.06, 55, 7, 1.76),
        (_, t) => {
          const step = walk ? ease(Math.min(t, 1 - t) / 0.275) : 1;
          const low = walk
            ? ease((Math.min(t, 1 - t) - 0.155) / 0.34)
            : phase(t, 0.5);
          const y = 0.93 - 0.086 * step - 0.33 * low;
          const z = walk ? -0.248 * step : -0.044;
          b.trunk(y, z, 7 + 9 * low, 0, -7);
          b.leg(1, v(0.15, 0.08, walk ? 0 : 0.244), Z);
          const ankle = elevated
            ? v(-0.133, 0.418, -0.671)
            : v(
                -0.14,
                0.08 + 0.112 * step + 0.087 * Math.sin(step * Math.PI),
                (walk ? -0.798 : -0.54) * step,
              );
          b.leg(
            -1,
            ankle,
            v(0, -step, 1 - 0.71 * step),
            elevated ? 108 : step * 64,
          );
          if (elevated) g.bench(v(-0.11, 0.209, -0.682), 0.318, 0, 0.48);
          if (style === "split") goblet();
          else for (const s of sides) relaxed(s);
        },
      );
    }
    function hinge(single: boolean, db: boolean) {
      return sequence(
        single ? 4.74 : db ? 4.06 : 4.31,
        shot(2.064, 0.965, 0.05, single ? 71 : 56, 8, single ? 2.12 : 1.87),
        (f) => {
          const tilt = 3 + (single ? 65 : 58) * f + 2 * Math.sin(f * Math.PI);
          const y = 0.935 - (single ? 0.064 : 0.125) * f;
          b.trunk(
            y,
            -(single ? 0.178 : 0.224) * f,
            tilt,
            0,
            -0.18 * tilt,
            0,
            single ? 0.096 * f : 0,
          );
          b.leg(1, v(0.15, 0.08, 0));
          if (single) {
            const a = plus(b.point("thigh", -1), turn(down, tilt), 0.846);
            b.leg(-1, a, turn(Z, tilt), tilt);
          } else b.leg(-1, v(-0.15, 0.08, 0));
          for (const s of sides) {
            const a = b.point("upper_arm", s);
            const p = b.arm(
              s,
              v(
                s * (db ? 0.262 : 0.27),
                a.y - 0.695 + (single ? 0.03 * f : 0),
                0.129 + 0.039 * f,
              ),
              v(s * 0.1, 0, -1),
              db ? turn(X, s * 51, Y) : X,
            );
            if (db) g.weight(p, turn(X, s * 51, Y));
            else if (s === 1) g.weight(v(0, p.y, p.z), X, true);
          }
        },
        0.543,
      );
    }
    function machineLegs(curl: boolean, single = false) {
      const y = 0.668;
      return sequence(
        curl ? 3.92 : single ? 3.62 : 3.75,
        shot(1.82, 0.829, 0.395, curl ? 111 : 52, 10, 1.97),
        (f) => {
          b.trunk(y, 0, -9, 0, 4);
          g.seat(y, 0, true);
          const pivot = v(0, y, 0.439);
          if (curl) g.pad(v(0, y + 0.143, 0.339));
          for (const s of sides) {
            const moving = !single || s === 1;
            const angle = moving ? (curl ? 9 + 91 * f : 92 - 83 * f) : 103;
            const axis = turn(Z, angle);
            const p = plus(plus(pivot, X, 0.14 * s), axis, 0.41);
            b.leg(s, p, Y, angle - 86);
            if (s === 1) {
              const roller = plus(
                plus(pivot, axis, 0.339),
                turn(Y, angle),
                curl ? -0.112 : 0.112,
              );
              g.pad(
                plus(roller, X, single ? 0.145 : 0),
                X,
                single ? 0.215 : 0.558,
              );
              g.rod(plus(pivot, X, 0.29), plus(roller, X, 0.29), 0.024, "iron");
              g.rod(plus(pivot, X, 0.29), v(0.29, 0.04, 0.43), 0.032, "iron");
              g.bar(plus(pivot, X, 0.29), X, 0.091, 0.053);
            }
            const hand = v(s * 0.258, y - 0.104, 0.145);
            const handle = turn(Z, -29);
            b.arm(
              s,
              hand,
              v(s * 0.37, -0.22, -1),
              handle.clone().multiplyScalar(-s),
            );
            g.bar(hand, handle, 0.212, 0.016, "rubber");
            g.rod(hand, v(s * 0.129, y - 0.169, 0.15), 0.017);
          }
        },
      );
    }
    function calves(standingUp: boolean, single: boolean, machine: boolean) {
      const lift = standingUp ? 0.093 : 0.078;
      return sequence(
        standingUp
          ? single
            ? 3.33
            : 3.19
          : single
            ? 3.13
            : machine
              ? 3.26
              : 3.01,
        standingUp
          ? shot(2.32, 1.112, 0, 133, 6)
          : shot(1.77, 0.82, 0.142, 65, 9),
        (f) => {
          const y = standingUp ? 1.028 + lift * f : 0.591;
          const front = standingUp ? 0 : 0.486;
          b.trunk(y, 0, standingUp ? 1 : 8);
          if (!standingUp) g.seat(y);
          g.box(v(0, 0.062, front + 0.152), v(0.544, 0.12, 0.186), 0, "iron");
          for (const s of sides) {
            const active = !single || s === 1;
            b.leg(
              s,
              active
                ? v(s * 0.143, 0.185 + lift * f, front - 0.024 * f)
                : standingUp
                  ? v(-0.146, 0.526, -0.37)
                  : v(-0.196, 0.08, 0.332),
              Z,
              active ? -5 + 43 * f : standingUp ? 42 : 0,
            );
            if (standingUp && machine) {
              const top = v(0.201 * s, y + 0.648, 0.013);
              g.pad(top, Z, 0.335);
              const p = plus(top, v(0.055 * s, -0.106, 0.242));
              b.arm(s, p, v(0.4 * s, -1, -0.24));
              g.bar(p, X, 0.179, 0.016, "rubber");
              g.rod(plus(top, Z, 0.14), plus(p, X, -0.08 * s), 0.019);
              g.rod(
                v(s * 0.37, 0.029, 0.322),
                v(s * 0.37, 1.958, 0.322),
                0.032,
                "iron",
              );
              g.rod(top, v(s * 0.37, top.y, 0.322), 0.023);
            } else if (standingUp) {
              if (s === 1) relaxed(s, 0, true);
              else {
                g.rod(
                  v(-0.359, 0, 0.416),
                  v(-0.359, 1.35, 0.416),
                  0.018,
                  "iron",
                );
                b.arm(s, v(-0.359, 1.226, 0.416), v(-1, -1, -0.2), Y);
              }
            } else {
              const knee = b.point("shin", s);
              const p = plus(knee, v(0, 0.186, -0.091));
              if (!active) {
                relaxed(s);
                continue;
              }
              if (machine) {
                g.pad(plus(p, Y, -0.044), X, 0.219);
                g.rod(
                  plus(p, X, 0.11 * s),
                  v(0.312 * s, 0.134, 0.233),
                  0.026,
                  "iron",
                );
                g.bar(plus(p, Y, 0.1), Z, 0.238, 0.018, "rubber");
                g.rod(p, plus(p, Y, 0.1), 0.023);
                b.arm(s, plus(p, Y, 0.1), v(s, -1, -0.2), v(0, 0, -s));
              } else {
                // Cup the outer plate with the palm above its cap. The
                // dumbbell is vertical, with the shaft resting over the knee.
                g.weight(plus(p, Y, 0.035), Y);
                const yaw = -s * 51;
                b.arm(
                  s,
                  plus(p, turn(v(0, 0.224, 0.014), yaw, Y)),
                  v(0.78 * s, -0.63, -0.16),
                  turn(X, yaw, Y),
                  0.355,
                  turn(v(0, -0.003, 0.085), yaw, Y),
                );
              }
            }
          }
        },
        0.376,
      );
    }
    function sled(calf: boolean) {
      return sequence(
        calf ? 3.11 : 4.68,
        shot(1.76, 0.82, 0.035, 63, 12, 2.46),
        (f) => {
          const axis = turn(Z, -45),
            normal = turn(Y, -45);
          const hip = v(0, 0.497, -0.22);
          b.trunk(hip.y, hip.z, -44, 0, 12);
          g.bench(
            plus(plus(hip, axis, -0.154), normal, 0.23),
            0.911,
            46,
            0.376,
            false,
          );
          g.seat(0.497, -0.22);
          const center = plus(hip, axis, calf ? 0.842 : 0.837 - 0.368 * f);
          const plate = plus(
            plus(center, axis, calf ? 0.104 + 0.075 * f : 0.099),
            normal,
            calf ? 0.237 : 0,
          );
          g.box(plate, v(0.635, 0.477, 0.06), -45, "iron");
          for (const s of sides) {
            const a = plus(plate, X, s * 0.376);
            g.rod(plus(a, axis, -0.684), plus(a, axis, 0.422), 0.029);
            g.rod(plus(plate, X, 0.255 * s), a, 0.029, "iron");
            g.bar(plus(a, X, s * 0.111), X, 0.075, 0.137, "rubber");
            b.leg(
              s,
              plus(center, X, 0.171 * s),
              normal,
              calf ? -139 + 30 * f : -135,
              7,
            );
            const p = v(0.282 * s, 0.414, -0.176);
            const gripAxis = turn(Z, -39);
            b.arm(s, p, v(s, -0.29, -1), gripAxis.clone().multiplyScalar(-s));
            g.bar(p, gripAxis, 0.25, 0.016, "rubber");
            g.rod(
              plus(p, gripAxis, -0.114),
              v(s * 0.166, 0.335, -0.31),
              0.018,
              "iron",
            );
          }
        },
        calf ? 0.37 : 0.56,
      );
    }
    function bridge(hipThrust: boolean, single = false, ball = false) {
      return sequence(
        hipThrust ? 4.21 : single ? 3.69 : ball ? 4.19 : 3.47,
        shot(1.39, 0.537, 0.072, ball ? 109 : 67, 18, ball ? 2.56 : 2.13),
        (f) => {
          const anchor = v(0, hipThrust ? 0.501 : 0.132, -0.477);
          const angle = hipThrust
            ? -60 - 30 * f
            : ball
              ? -107 - 9 * f
              : -90 - 30 * f;
          const hip = plus(anchor, turn(Y, angle), -0.502);
          b.trunk(hip.y, hip.z, angle, 0, hipThrust ? 24 : ball ? 18 : 26 * f);
          if (hipThrust) {
            g.bench(v(0, 0.334, -0.578), 0.364, 0, 1.179);
            g.weight(plus(hip, Y, 0.157), X, true);
            g.pad(plus(hip, Y, 0.157), X, 0.345);
          } else g.mat(-0.046);
          const ballAt = v(0, 0.256, 0.821 - 0.368 * f);
          if (ball) {
            g.orb(ballAt, 0.256, "ball");
            g.bar(ballAt, Y, 0.009, 0.257, "iron");
          }
          for (const s of sides) {
            const ankle = ball
              ? plus(ballAt, v(s * 0.117, 0.305, -0.024))
              : single && s === -1
                ? plus(hip, v(-0.131, 0.282, 0.789))
                : v(0.147 * s, 0.081, 0.462);
            b.leg(
              s,
              ankle,
              Y,
              ball ? -62 + 37 * f : single && s === -1 ? -48 : 0,
            );
            if (hipThrust)
              b.arm(
                s,
                plus(hip, v(0.311 * s, 0.157, 0)),
                v(0.45 * s, 0.35, -1),
                X,
              );
            else
              b.arm(
                s,
                v(s * 0.371, 0.02665, 0.143),
                v(s, -1, -0.43),
                X,
                0,
                v(0, -0.0046, 0.082),
              );
          }
        },
      );
    }
    switch (id) {
      case "hack-squat":
        return squat("hack");
      case "smith-squat":
        return squat("smith");
      case "chair-squat":
        return squat("chair");
      case "goblet-squat":
        return squat("goblet");
      case "bulgarian-split-squat":
        return lunge("elevated");
      case "goblet-split-squat":
        return lunge("split");
      case "bodyweight-reverse-lunge":
        return lunge("reverse");
      case "romanian-deadlift":
        return hinge(false, false);
      case "single-leg-barbell-rdl":
        return hinge(true, false);
      case "dumbbell-rdl":
        return hinge(false, true);
      case "leg-extension":
        return machineLegs(false);
      case "single-leg-machine-extension":
        return machineLegs(false, true);
      case "seated-leg-curl":
        return machineLegs(true);
      case "standing-calf-raises":
        return calves(true, false, true);
      case "standing-single-leg-dumbbell-calf-raise":
        return calves(true, true, false);
      case "seated-calf-raises":
        return calves(false, false, true);
      case "seated-dumbbell-calf-raise":
        return calves(false, false, false);
      case "single-leg-seated-dumbbell-calf-raise":
        return calves(false, true, false);
      case "leg-press":
        return sled(false);
      case "leg-press-calf-raise":
        return sled(true);
      case "hip-thrust":
        return bridge(true);
      case "glute-bridge":
        return bridge(false);
      case "single-leg-glute-bridge":
        return bridge(false, true);
      case "exercise-ball-leg-curl":
        return bridge(false, false, true);
      case "lying-leg-curl":
        return sequence(3.92, shot(1.52, 0.688, 0, 118, 19, 2.18), (f) => {
          b.trunk(0.659, 0, 90, 0, -9);
          g.bench(v(0, 0.482, 0.157), 1.185);
          const axis = turn(v(0, 0, -1), 4 + 103 * f);
          const pivot = v(0, 0.659, -0.455);
          const p = plus(plus(pivot, axis, 0.345), turn(Y, 4 + 103 * f), 0.111);
          g.pad(p);
          g.rod(plus(p, X, 0.256), plus(pivot, X, 0.256), 0.024);
          g.rod(plus(pivot, X, 0.256), v(0.256, 0.052, -0.482), 0.031, "iron");
          for (const s of sides) {
            b.leg(
              s,
              plus(plus(pivot, X, 0.144 * s), axis, 0.402),
              down,
              91 + 96 * f,
            );
            const grip = v(s * 0.235, 0.45, 0.696);
            b.arm(s, grip, v(0.4 * s, -1, -0.83), X);
            g.bar(grip, X, 0.204, 0.018, "rubber");
            g.rod(grip, v(0.104 * s, 0.445, 0.612), 0.02);
          }
        });
      case "supported-sissy-squat":
        return sequence(
          4.23,
          shot(2.09, 0.949, 0.124, 74, 6),
          (f) => {
            const angle = 29 * f;
            const ankle = v(0, 0.08 + 0.084 * f, -0.019 * f);
            const hip = plus(
              plus(ankle, turn(Y, 41 * f), 0.407),
              turn(Y, -angle),
              0.448,
            );
            b.trunk(hip.y, hip.z, -angle);
            for (const s of sides)
              b.leg(s, plus(ankle, X, s * 0.146), Z, 33 * f);
            g.rod(v(0.372, 0.024, 0.131), v(0.372, 1.28, 0.131), 0.018, "iron");
            b.arm(1, v(0.372, 1.204, 0.131), v(1, -1, -1), Y);
            b.arm(
              -1,
              plus(b.point("chest"), v(-0.044, 0.113, 0.167)),
              v(-1, -1, 0),
              Y,
              0.29,
            );
          },
          0.54,
        );
      case "weighted-crunch":
        return sequence(3.66, shot(1.272, 0.441, 0, 53, 23, 2.013), (f) => {
          b.trunk(0.142, 0, -90, 41 * f, 13 * f);
          feet(0.146, 0.487);
          g.mat();
          const p = plus(
            b.point("chest"),
            turn(v(0, 0.137, 0.203), -90 + 41 * f),
          );
          g.bar(p, turn(Z, -90 + 41 * f), 0.036, 0.165, "iron");
          for (const s of sides)
            b.arm(
              s,
              plus(p, X, s * 0.157),
              v(s, -0.2, 0.43),
              turn(v(0, 0, -s), 41 * f),
            );
        });
      case "cable-crunch":
      case "standing-cable-crunch": {
        const kneel = id === "cable-crunch";
        return sequence(
          kneel ? 3.85 : 3.96,
          shot(kneel ? 1.754 : 2.167, kneel ? 0.838 : 1.025, 0.27, 66, 11),
          (f) => {
            if (kneel) {
              b.trunk(0.521, 0, 12 + 15 * f, 38 * f, 8 * f);
              g.mat();
              for (const s of sides)
                b.leg(s, v(0.15 * s, 0.069, -0.421), down, 169);
            } else {
              b.trunk(0.892, -0.072, 9 + 10 * f, 34 * f, 7 * f);
              feet(0.193);
            }
            const p = b.point("head"),
              join = plus(
                p,
                turn(v(0, 0.229, 0.117), kneel ? 12 + 53 * f : 9 + 44 * f),
              );
            for (const s of sides) {
              const handle = turn(
                v(0, -s, 0),
                kneel ? 47 + 46 * f : 48 + 39 * f,
              );
              const end = b.arm(
                s,
                plus(p, v(s * 0.14, 0.043, 0.082)),
                v(s * 0.18, -1, 1),
                handle,
              );
              const point = plus(end, handle, -s * 0.061);
              g.bar(end, handle, 0.123, 0.014, "rubber");
              g.rod(point, join, 0.013, "rubber");
              g.orb(plus(end, handle, s * 0.057), 0.023);
            }
            g.pulley(v(0, kneel ? 1.866 : 2.174, 1.044), join);
          },
        );
      }
      default:
        return cardio(id, b, g);
    }
  }
}
