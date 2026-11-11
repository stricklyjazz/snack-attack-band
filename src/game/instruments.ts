import Phaser from 'phaser';

/*
 * Snack Attack Band - simple instrument drawings (placeholders until there is
 * real art of Chip playing each one). Each is drawn around (0, 0), about
 * 110 pixels wide at scale 1.
 */

const OUTLINE = 0x2c105a;

export function drawInstrument(scene: Phaser.Scene, name: string, x: number, y: number, scale = 1) {
  const g = scene.add.graphics({ x, y });
  g.setScale(scale);
  switch (name) {
    case 'Mic':
      g.fillStyle(0x30303f, 1);
      g.fillRoundedRect(-9, -8, 18, 56, 6);
      g.lineStyle(3, OUTLINE, 1);
      g.strokeRoundedRect(-9, -8, 18, 56, 6);
      g.fillStyle(0x9a9ab0, 1);
      g.fillCircle(0, -28, 22);
      g.lineStyle(4, OUTLINE, 1);
      g.strokeCircle(0, -28, 22);
      g.lineStyle(2, 0x5a5a70, 1);
      g.lineBetween(-14, -34, 14, -34);
      g.lineBetween(-16, -24, 16, -24);
      break;
    case 'Guitar':
      g.lineStyle(10, 0x7a4a22, 1);
      g.lineBetween(10, -10, 48, -56);
      g.fillStyle(0x3a2a1a, 1);
      g.fillRect(42, -66, 12, 14);
      g.fillStyle(0xe43b3b, 1);
      g.lineStyle(4, OUTLINE, 1);
      g.fillCircle(-19, 13, 26);
      g.strokeCircle(-19, 13, 26);
      g.fillCircle(-5, -14, 20);
      g.strokeCircle(-5, -14, 20);
      g.fillCircle(-19, 13, 22); // hide the line between the two circles
      g.fillStyle(OUTLINE, 1);
      g.fillCircle(-9, -1, 7);
      break;
    case 'Drums':
      g.fillStyle(0x3f8cff, 1);
      g.fillRoundedRect(-44, -14, 88, 56, 12);
      g.lineStyle(4, OUTLINE, 1);
      g.strokeRoundedRect(-44, -14, 88, 56, 12);
      g.fillStyle(0xf2f2f2, 1);
      g.fillEllipse(0, -14, 88, 24);
      g.strokeEllipse(0, -14, 88, 24);
      g.lineStyle(7, 0xe8c080, 1);
      g.lineBetween(-40, -56, -6, -20);
      g.lineBetween(40, -56, 6, -20);
      break;
    case 'Keyboard':
      g.fillStyle(0x302255, 1);
      g.fillRoundedRect(-54, -24, 108, 48, 8);
      g.lineStyle(4, OUTLINE, 1);
      g.strokeRoundedRect(-54, -24, 108, 48, 8);
      g.fillStyle(0xffffff, 1);
      for (let i = 0; i < 7; i++) g.fillRect(-46 + i * 13.5, -12, 10, 30);
      g.fillStyle(0x101010, 1);
      for (const i of [0, 1, 3, 4, 5]) g.fillRect(-38 + i * 13.5, -12, 6, 16);
      break;
    case 'Saxophone':
      g.lineStyle(16, 0xf0b42a, 1);
      g.lineBetween(-6, -54, -6, 20);
      g.beginPath();
      g.arc(16, 18, 22, 0, Math.PI, false); // the curve at the bottom
      g.strokePath();
      g.fillStyle(0xf0b42a, 1);
      g.fillCircle(33, -6, 16);
      g.lineStyle(3, OUTLINE, 1);
      g.strokeCircle(33, -6, 16);
      g.lineStyle(6, OUTLINE, 1);
      g.lineBetween(-6, -54, -22, -62);
      break;
    default: // 'DJ decks'
      g.fillStyle(0x261a48, 1);
      g.fillRoundedRect(-56, -22, 112, 52, 10);
      g.lineStyle(4, OUTLINE, 1);
      g.strokeRoundedRect(-56, -22, 112, 52, 10);
      for (const dx of [-28, 28]) {
        g.fillStyle(0x141414, 1);
        g.fillCircle(dx, 4, 22);
        g.lineStyle(3, 0x9a7aff, 1);
        g.strokeCircle(dx, 4, 22);
        g.fillStyle(0xff4f9a, 1);
        g.fillCircle(dx, 4, 7);
      }
  }
  return g;
}
