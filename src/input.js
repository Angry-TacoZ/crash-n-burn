import { clamp } from "./circuits.js";
export function deadzone(v) {
  if (!Number.isFinite(v)) return 0;
  const travel = clamp((Math.abs(v) - 0.065) / 0.935, 0, 1);
  return Math.sign(v) * travel * (0.48 + 0.52 * travel);
}
export function mapPad(p) {
  const button = (i) => {
    const v = p?.buttons?.[i]?.value;
    return Number.isFinite(v) ? clamp(v, 0, 1) : 0;
  };
  return {
    gas: button(7),
    brake: button(6),
    steer: deadzone(p?.axes?.[0]),
    back: button(4) > 0.45 || button(11) > 0.45,
  };
}
export class Inputs {
  constructor(action) {
    this.keys = new Set();
    this.last = new Set();
    this.action = action;
    this.pad = null;
    this.hadPad = false;
    const actions = {
      Escape: "pause",
      KeyP: "pause",
      KeyC: "camera",
      KeyR: "rejoin",
      KeyF: "fullscreen",
    };
    addEventListener("keydown", (e) => {
      if (e.target.matches("input,textarea")) return;
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
          e.code,
        )
      )
        e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat && actions[e.code]) action(actions[e.code]);
      if (!e.repeat && e.code.startsWith("Arrow"))
        action(e.code.slice(5).toLowerCase());
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => {
      this.keys.clear();
      action("blur");
    });
  }
  poll() {
    const pad = Array.from(navigator.getGamepads?.() || []).find(
      (p) => p?.connected && p.mapping === "standard",
    );
    this.pad = pad || null;
    if (!pad) {
      if (this.hadPad) this.action("disconnect");
      this.hadPad = false;
      this.last.clear();
    } else {
      this.hadPad = true;
      const active = new Set();
      for (const [i, cmd] of [
        [0, "accept"],
        [1, "cancel"],
        [2, "rejoin"],
        [3, "camera"],
        [8, "help"],
        [9, "pause"],
        [12, "up"],
        [13, "down"],
        [14, "left"],
        [15, "right"],
      ]) {
        if (pad.buttons[i]?.pressed) active.add(cmd);
      }
      for (const cmd of active) if (!this.last.has(cmd)) this.action(cmd);
      this.last = active;
    }
    const { gas, brake, steer, back } = mapPad(pad),
      k = this.keys;
    return {
      gas: Math.max(gas, Number(k.has("KeyW") || k.has("ArrowUp"))),
      brake: Math.max(
        brake,
        Number(k.has("KeyS") || k.has("ArrowDown") || k.has("Space")),
      ),
      steer: clamp(
        steer +
          Number(k.has("KeyD") || k.has("ArrowRight")) -
          Number(k.has("KeyA") || k.has("ArrowLeft")),
        -1,
        1,
      ),
      back: back || k.has("KeyB"),
    };
  }
  rumble(intensity) {
    const motor = this.pad?.vibrationActuator;
    if (motor?.playEffect)
      motor
        .playEffect("dual-rumble", {
          duration: 140,
          strongMagnitude: clamp(intensity / 20, 0, 1),
          weakMagnitude: 0.25,
        })
        .catch(() => {});
  }
}
