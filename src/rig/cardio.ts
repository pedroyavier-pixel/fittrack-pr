import type { MotionId } from "./catalog";
import type { Gear } from "./gear";
import {
  along,
  clamp,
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
} from "./pose";
import { phase, shot, type Action } from "./actions";

const tau = Math.PI * 2;
const wave = (t: number) => Math.sin(t * tau);
const loop = (t: number) => t - Math.floor(t);
export function cardio(id: MotionId, b: Pose, g: Gear): Action {
  // Stance and swing are distinct. The apparatus moves under the feet in
  // treadmill coordinates so a stride can repeat without a camera cut.
  function gait(
    speed: "walk" | "run" | "transition" | "hill" | "step",
  ): Action {
    const hill = speed === "hill",
      stairs = speed === "step",
      alternate = speed === "transition";
    return {
      duration: alternate
        ? 6.8
        : stairs
          ? 2.06
          : hill
            ? 1.87
            : speed === "walk"
              ? 1.38
              : 1.03,
      frame: shot(
        stairs ? 2.38 : 2.19,
        stairs ? 1.067 : 0.997,
        0,
        stairs ? 57 : 63,
        7,
        1.79,
      ),
      pose: (t) => {
        const running = alternate
          ? ease((0.5 - Math.abs(0.5 - t) - 0.12) * 4)
          : speed === "run"
            ? 1
            : 0;
        const clock = alternate ? 4 * t - 0.17 * wave(t) : t;
        const span = stairs ? 0.237 : hill ? 0.252 : 0.258 + 0.047 * running;
        const rise = stairs ? 0.177 : hill ? 0.097 : 0;
        const hip =
          (stairs ? 0.895 : hill ? 0.949 : 0.913) -
          (stairs ? 0.027 : 0.019) * Math.cos(2 * clock * tau) +
          running * (-0.031 * Math.sin(2 * clock * tau) - 0.028);
        b.trunk(
          hip,
          0,
          hill ? 14 : stairs ? 11 : 4 + 7 * running,
          0,
          -5,
          (5 + 2 * running) * wave(clock - 0.04),
          0.018 * wave(clock - 0.043),
        );
        for (const s of sides) {
          const u = loop(clock + (s < 0 ? 0.5 : 0)),
            support = 0.6 - 0.218 * running;
          const swing = clamp((u - support) / (1 - support)),
            stance = clamp(u / support);
          const lift = Math.sin(Math.PI * swing);
          const heel = 1 - ease(stance / 0.19);
          const toe = ease((stance - 0.76) / 0.24);
          // Match the travelling tread in stance. During swing advance two
          // steps and raise the toes before passing the lip of the next one.
          const tread = 0.5 - 2 * u + 2 * ease(swing);
          const z = stairs
            ? 0.044 + 0.368 * tread
            : span * (1 - 2 * stance + 2 * ease(swing)) -
              0.115 * running * lift;
          const roll =
            stance < 1
              ? -8 * heel + (18 + 8 * running) * toe
              : (18 + 8 * running) * (1 - ease(swing)) -
                8 * ease(swing) +
                (9 + 27 * running) * lift;
          const pitch = stairs ? 12 * lift : roll - (hill ? 11 : 0);
          const y = stairs
            ? 0.156 + 0.147 * tread + 0.165 * lift
            : 0.082 +
              rise * 0.5 +
              (hill ? 0.1944 * z : 0) +
              0.063 * Math.max(0, -Math.sin(rad(roll))) +
              0.166 * Math.max(0, Math.sin(rad(roll))) +
              lift * (0.068 + 0.122 * running);
          b.leg(s, v(s * (0.115 - 0.014 * running), y, z), Z, pitch);
          const shoulder = b.point("upper_arm", s);
          const arm = turn(
            v(0.03 * s, -0.334, 0),
            Math.cos(tau * (u - 0.026)) * (22 + 14 * running) + 4 * running,
          );
          const fore = turn(
            v(0.014 * s, -0.361, 0),
            Math.cos(tau * (u - 0.032)) * (18 + 12 * running) -
              25 -
              58 * running,
          );
          b.arm(
            s,
            plus(plus(shoulder, arm), fore),
            v(s * 0.17, -0.19, -1),
            turn(
              v(0, 0, -s),
              Math.cos(tau * (u - 0.032)) * (18 + 12 * running) -
                25 -
                58 * running,
            ),
            0.28,
          );
        }
        if (stairs) {
          for (let j = -2; j < 3; j++) {
            const pos = loop((j + 2 - 2 * clock) / 5) * 5 - 2.5;
            const p = v(0, 0.021 + pos * 0.147, 0.124 + pos * 0.368);
            const step = g.box(p, v(0.621, 0.104, 0.369), 0, "iron");
            step.scale.x *= Math.max(0.006, clamp((2.5 - Math.abs(pos)) * 2));
          }
          g.rod(v(-0.424, 0.786, -0.715), v(-0.424, 1.478, 0.994), 0.025);
        } else
          g.box(
            v(0, -0.02 + rise * 0.5, 0),
            v(0.666, 0.036, 1.371),
            hill ? -11 : 0,
            "rubber",
          );
      },
    };
  }
  function pedals(elliptical: boolean): Action {
    return {
      duration: elliptical ? 2.03 : 1.62,
      frame: shot(2.17, 1.001, 0.133, 56, 9),
      pose: (t) => {
        const hip = elliptical ? 0.986 - 0.029 * Math.cos(tau * 2 * t) : 0.975;
        b.trunk(hip, 0, elliptical ? 7 : 29, 0, elliptical ? -5 : -18);
        g.bar(v(0, 0.042, 0.15), Z, 1.36, 0.044, "iron");
        for (const z of [-0.466, 0.766])
          g.bar(v(0, 0.041, z), X, 0.597, 0.043, "rubber");
        if (!elliptical) {
          g.box(v(0, 0.825, -0.02), v(0.25, 0.068, 0.298));
          g.rod(v(0, 0.039, 0), v(0, 0.825, 0), 0.043, "iron");
          g.bar(v(0, 0.317, 0.469), X, 0.156, 0.248, "iron");
          g.rod(v(0, 0.049, 0.61), v(0, 1.29, 0.666), 0.038, "iron");
          g.bar(v(0, 1.29, 0.666), X, 0.614, 0.017, "rubber");
          g.rod(v(0, 0.598, 0), v(0, 0.183, 0.599), 0.038, "iron");
          g.rod(v(0, 0.283, 0.165), v(0, 0.039, 0), 0.031, "rubber");
          for (const s of sides) {
            const hub = v(s * 0.084, 0.317, 0.469);
            g.bar(hub, X, 0.014, 0.227, "rubber");
            g.bar(hub, X, 0.017, 0.191, "steel");
            g.bar(hub, X, 0.019, 0.177, "iron");
            g.bar(hub, X, 0.022, 0.046, "rubber");
            g.rod(
              plus(hub, X, s * 0.009),
              plus(hub, turn(Y, 360 * t), 0.162),
              0.007,
              "trim",
            );
            g.bar(v(0.195 * s, 1.29, 0.666), X, 0.009, 0.019, "trim");
          }
        } else {
          g.rod(v(0, 0.057, 0.622), v(0, 1.209, 0.558), 0.039, "iron");
          g.box(v(0, 1.259, 0.557), v(0.265, 0.169, 0.046), -13, "rubber");
          g.box(v(0, 1.259, 0.53), v(0.218, 0.115, 0.008), -13, "iron");
          g.bar(v(0, 0.276, 0.614), X, 0.176, 0.226, "rubber");
          for (const s of sides) {
            g.bar(v(s * 0.099, 0.276, 0.614), X, 0.026, 0.168, "iron");
            g.bar(v(s * 0.119, 0.276, 0.614), X, 0.022, 0.034, "trim");
          }
        }
        const pivot = v(0, 0.283, 0.165);
        for (const s of sides) {
          const a = s * wave(t),
            h = s * Math.cos(t * tau);
          const p = v(
            s * 0.129,
            (elliptical ? 0.185 : 0.283) + (elliptical ? 0.067 : 0.171) * h,
            (elliptical ? 0 : 0.165) + (elliptical ? 0.334 : 0.171) * a,
          );
          const angle = elliptical ? 0 : 6 * h - 3 * a;
          const ankle = plus(p, turn(v(0, 0.098, -0.091), angle));
          b.leg(s, ankle, Z, angle);
          g.box(p, v(0.136, 0.033, elliptical ? 0.466 : 0.168), angle, "pad");
          if (elliptical) {
            const handle = v(0.282 * s, 1.462, 0.504 - 0.16 * a);
            const drive = v(0.134 * s, 0.276 + 0.125 * h, 0.614 + 0.125 * a);
            g.rod(v(0.134 * s, 0.276, 0.614), drive, 0.019, "steel");
            g.rod(drive, v(0.282 * s, p.y, 0.558 + 0.212 * a), 0.022, "iron");
            g.bar(v(0.137 * s, 0.275, 0.614), X, 0.057, 0.018);
            g.rod(p, v(0.282 * s, p.y, 0.558 + 0.212 * a), 0.023);
            g.rod(v(0.282 * s, p.y, 0.558 + 0.212 * a), handle, 0.024, "iron");
            const shaft = turn(Y, -35 + 12 * a);
            g.bar(handle, shaft, 0.318, 0.016, "rubber");
            b.arm(
              s,
              handle,
              v(0.25 * s, -1, -0.28),
              shaft.clone().multiplyScalar(-s),
            );
          } else {
            g.rod(plus(pivot, X, 0.129 * s), p, 0.018);
            g.bar(pivot, X, 0.269, 0.052, "iron");
            b.arm(s, v(s * 0.244, 1.29, 0.666), v(0.5 * s, -1, -1), X);
          }
        }
      },
    };
  }
  switch (id) {
    case "walk":
      return gait("walk");
    case "run":
      return gait("run");
    case "walk_run":
      return gait("transition");
    case "hike":
      return gait("hill");
    case "stairs":
      return gait("step");
    case "cycle":
      return pedals(false);
    case "elliptical":
      return pedals(true);
    case "row":
      return {
        duration: 3.65,
        frame: shot(1.826, 0.779, 0.135, 68, 12, 2.48),
        pose: (t) => {
          const drive = phase(t, 0.366);
          const leg = ease(drive / 0.646),
            swing = ease((drive - 0.34) / 0.475),
            pull = ease((drive - 0.643) / 0.357);
          const z = 0.124 - 0.486 * leg;
          b.trunk(0.489, z, 16 - 30 * swing);
          g.box(v(0, 0.345, z), v(0.348, 0.083, 0.267));
          g.bar(v(0, 0.256, 0.088), Z, 1.761, 0.048, "iron");
          g.bar(v(0, 0.375, 0.991), X, 0.294, 0.281, "iron");
          const grip = plus(
            b.point("chest"),
            v(0, 0.197 - 0.126 * pull, 0.663 - 0.474 * pull),
          );
          const guide = v(0, 0.596, 0.977);
          const bar = g.kit.get("straight");
          bar.root.rotation.x = Math.atan2(guide.z - grip.z, guide.y - grip.y);
          bar.root.position
            .copy(grip)
            .addScaledVector(guide.clone().sub(grip).normalize(), 0.066);
          g.rod(bar.point("Attach"), guide, 0.006, "cable");
          g.bar(guide, X, 0.069, 0.022, "rubber");
          for (const s of sides) {
            const hub = v(0.153 * s, 0.375, 0.991);
            g.bar(hub, X, 0.016, 0.228, "rubber");
            g.bar(hub, X, 0.025, 0.117, "steel");
            g.bar(hub, X, 0.032, 0.081, "iron");
            g.bar(plus(hub, X, s * 0.018), X, 0.006, 0.026, "trim");
            const support = v(0.148 * s, 0.198, 0.539);
            g.rod(v(0, 0.251, 0.539), support, 0.026, "iron");
            g.rod(
              v(0.15 * s, 0.035, 0.795),
              v(0.15 * s, 0.375, 0.991),
              0.026,
              "iron",
            );
            g.bar(v(s * 0.107, 0.292, z), X, 0.047, 0.042, "rubber");
          }
          for (const s of sides) {
            b.leg(s, v(0.14 * s, 0.259, 0.438), Y, -34);
            g.box(
              v(0.148 * s, 0.216, 0.539),
              v(0.149, 0.329, 0.034),
              -42,
              "pad",
            );
            b.arm(s, plus(grip, X, 0.204 * s), v(s * 0.34, -0.42, -1));
            g.rod(v(0, 0.04, 0.795 * s), v(0, 0.255, 0.795 * s), 0.039, "iron");
            g.bar(v(0, 0.042, 0.795 * s), X, 0.523, 0.042);
          }
        },
      };
    case "adaptive":
      return {
        duration: 2.32,
        frame: shot(1.738, 0.784, 0.245, 42, 9),
        pose: (t) => {
          b.trunk(0.556, 0, -9, 0, 5);
          g.adjustable(v(0, 0, -0.137), 73.3, 0, 0.388);
          g.rod(v(0, 0.034, 0.726), v(0, 1.056, 0.456), 0.042, "iron");
          g.bar(v(0, 1.056, 0.456), X, 0.352, 0.061, "iron");
          for (const s of sides) {
            b.leg(s, v(s * 0.21, 0.084, 0.444));
            const p = v(
              0.242 * s,
              1.056 + 0.143 * s * wave(t),
              0.456 + 0.143 * s * Math.cos(t * tau),
            );
            g.rod(v(0.161 * s, 1.056, 0.456), plus(p, X, -0.081 * s), 0.017);
            g.bar(p, X, 0.174, 0.018, "rubber");
            b.arm(s, p, v(s * 0.396, -1, -0.2));
          }
        },
      };
    case "rope":
      return {
        duration: 1.12,
        frame: shot(2.446, 1.051, 0, 31, 5, 1.843, -0.031),
        pose: (t) => {
          const angle = tau * t;
          const flight = Math.min(t, 1 - t) / 0.244;
          const air = Math.max(0, 1 - flight * flight);
          const loading = ease((0.004 - air + 0.27) / 0.27);
          const y =
            0.896 + 0.137 * air - 0.035 * loading * (1 + Math.sin(angle)) * 0.5;
          b.trunk(y);
          const edge = v(0, y + 0.003, 0);
          const tips = [];
          for (const s of sides) {
            b.leg(s, v(0.111 * s, 0.082 + 0.139 * air, 0), Z, 24 * air);
            const h = plus(
              edge,
              v(
                0.459 * s,
                -0.052 * Math.cos(angle),
                0.204 + 0.063 * Math.sin(angle),
              ),
            );
            b.arm(s, h, v(s * 0.39, 0, -1), X);
            g.bar(h, X, 0.193, 0.018, "rubber");
            tips.push(plus(h, X, s * 0.096));
          }
          let prev = tips[0];
          for (let j = 1; j <= 22; j++) {
            const w = j / 22;
            const p = plus(
              along(tips[0], tips[1], 0.5 - 0.5 * Math.cos(w * Math.PI)),
              v(0, -Math.cos(angle), Math.sin(angle)),
              1.003 * Math.sin(w * Math.PI),
            );
            g.rod(prev, p, 0.0055, "trim");
            prev = p;
          }
        },
      };
    case "dance":
      return {
        duration: 3.41,
        frame: shot(2.046, 0.958, 0, 8, 5, 1.78),
        pose: (t) => {
          const step = -Math.cos(tau * t),
            x = 0.152 * step;
          b.trunk(
            0.871 + 0.026 * Math.cos(tau * t * 4),
            0,
            4,
            0,
            -4,
            9 * step,
            x,
          );
          for (const s of sides) {
            const outward = ease(4 * t - (s < 0 ? 1 : 0));
            const inward = ease(4 * t - (s > 0 ? 3 : 2));
            const transfer = outward - inward;
            b.leg(
              s,
              v(
                s * 0.103 + 0.304 * (transfer - 0.5),
                0.082 + 0.061 * Math.sin(Math.PI * transfer),
                0.023 * s,
              ),
              v(s * 0.2, 0, 1),
            );
            b.arm(
              s,
              plus(
                b.point("upper_arm", s),
                v(
                  s * (0.234 + 0.143 * s * step),
                  -0.471 + 0.125 * s * step,
                  0.301,
                ),
              ),
              v(s, -0.4, -1),
              v(0, 0, -s),
              0.32,
            );
          }
        },
      };
    case "beach_tennis":
      return {
        duration: 2.85,
        frame: shot(2.089, 0.97, 0.181, 29, 8, 2.62),
        pose: (t) => {
          const f = phase(t, 0.413);
          b.trunk(0.844 + 0.046 * f, 0.11 * f, 8, 0, -7, 26 - 46 * f);
          const step = ease(t / 0.284) - ease((t - 0.708) / 0.292);
          b.leg(
            -1,
            v(
              -0.242,
              0.082 + 0.061 * Math.sin(Math.PI * step),
              0.131 + 0.165 * step,
            ),
          );
          b.leg(1, v(0.219, 0.08, -0.146), Z);
          b.arm(-1, v(-0.416, 1.192, 0.385), v(-1, -0.49, -1), Z, 0.137);
          const p = v(0.701 - 0.424 * f, 1.344 + 0.073 * f, 0.173 + 0.586 * f);
          const axis = turn(v(0.638, 0.77, 0), 32 * f, Z).applyAxisAngle(
            X,
            rad(-24 + 12 * f),
          );
          b.arm(1, p, v(0.31, -1, -0.5), axis);
          g.bar(p, axis, 0.254, 0.017, "rubber");
          const face = g.orb(plus(p, axis, 0.264), 0.151, "iron");
          face.scale.set(0.121, 0.173, 0.018);
          face.rotation.set(rad(-24 + 12 * f), 0, rad(-40 + 32 * f));
          const dt = t - 0.413;
          const hit = plus(
            v(0.277, 1.417, 0.759),
            turn(v(0.638, 0.77, 0), 32, Z).applyAxisAngle(X, rad(-12)),
            0.264,
          );
          const ball = g.orb(
            plus(
              hit,
              v(1.11 * dt, -0.78 * dt * dt, 0.053 + 2.89 * Math.abs(dt)),
            ),
            0.038,
            "trim",
          );
          ball.scale.multiplyScalar(clamp((0.316 - Math.abs(dt)) * 15));
          g.box(v(0, -0.02, 0.104), v(1.83, 0.04, 1.598), 0, "pad");
        },
      };
    case "swim":
      return {
        duration: 2.74,
        frame: shot(1.718, 0.911, 0.212, 61, 23, 2.893, 0.39),
        pose: (t) => {
          b.trunk(0.85 + 0.008 * wave(2 * t), 0, 90, 0, -6, 24 * wave(t));
          b.bones.head.rotateY(rad(24 * ease((wave(t - 0.06) - 0.26) / 0.74)));
          g.box(v(0, 0.946, 0.226), v(1.632, 0.009, 2.89), 0, "glass");
          for (const s of sides) {
            const u = loop(t + (s < 0 ? 0.5 : 0)),
              angle = 360 * u;
            b.leg(
              s,
              v(0.134 * s, 0.832 + 0.153 * s * wave(3 * t), -0.829),
              v(0, -1, 0),
              117,
            );
            b.lift(s, 9 + 10 * Math.cos(tau * u));
            const pull = clamp(Math.sin(tau * u));
            const recovery = clamp(-Math.sin(tau * u));
            const p = plus(
              b.point("upper_arm", s),
              turn(
                v(
                  (0.101 + 0.136 * recovery) * s,
                  0,
                  0.668 - 0.185 * pull - 0.238 * recovery,
                ),
                angle,
              ),
            );
            b.arm(s, p, v(s, -0.13 + 0.66 * recovery, 0), X, 0.064);
          }
        },
      };
    case "mobility":
      return {
        duration: 5.96,
        frame: shot(1.247, 0.462, 0.177, 65, 15, 1.93),
        pose: (t) => {
          const f = phase(t, 0.467);
          b.trunk(0.522, 0, 90 - 17 * f, -10 + 43 * f, -6 + 31 * f);
          g.mat(0.097);
          for (const s of sides) {
            b.leg(s, v(s * 0.154, 0.072, -0.42), v(0, -1, 0.2), 169);
            b.arm(
              s,
              v(s * 0.235, 0.02665, 0.56),
              v(0.27 * s, 0, -1),
              X,
              0,
              v(0, -0.0046, 0.082),
            );
          }
        },
      };
    default:
      throw Error("Falta definir la acción " + id);
  }
}
