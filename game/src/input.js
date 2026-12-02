// Keyboard input: arrows + WASD, Space (drift), Shift (boost), P/Esc (pause),
// Enter (confirm / start). Written fresh in this session.
export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, consumed once per frame
    this.onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!this.keys.has(e.key)) this.pressed.add(e.key);
      this.keys.add(e.key);
    };
    this.onKeyUp = (e) => this.keys.delete(e.key);
    this.onBlur = () => { this.keys.clear(); };
  }

  attach() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // True once for the frame the key went down.
  hit(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  endFrame() {
    this.pressed.clear();
  }

  // Driving state: { steer (-1..1), throttle (0..1), brake (0..1), drift, boost }
  drive() {
    const left = this.down('ArrowLeft', 'a', 'A');
    const right = this.down('ArrowRight', 'd', 'D');
    const up = this.down('ArrowUp', 'w', 'W');
    const downKey = this.down('ArrowDown', 's', 'S');
    return {
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      throttle: up ? 1 : 0,
      brake: downKey ? 1 : 0,
      drift: this.down(' '),
      boost: this.down('Shift'),
    };
  }
}
