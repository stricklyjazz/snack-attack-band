import Phaser from 'phaser';
import { unlockAll, updateSave } from './save';

/*
 * Snack Attack Band - TEST JUMP menu (for grown-ups testing the game).
 *
 * Only exists while running "npm run dev". The real game never shows it.
 * On the title screen press T to open or close it, then press a number
 * (or click a line) to jump straight to that part of the game.
 * B still jumps straight to the boss.
 *
 * None of these jumps change the save by themselves (playing a song or
 * beating the boss after the jump saves as usual; naming a Snackimal in the
 * pop-up saves its name), EXCEPT U, which unlocks everything and saves it
 * (Settings > Hold to start over resets it).
 */

const FONT = 'Poppins, "Arial Rounded MT Bold", Arial, sans-serif';

type Jump = { key: string; label: string; scene: string; data?: object; unlock?: boolean };

// Step numbers come from COURSE in newKeys.ts:
// 0 Lesson 1 (F J), 1 Lesson 2, 2 Lesson 3, 3 Review, 4 Lesson 4 (A), 5 Lesson 5, 6 Home row review, 7 Pizza Rock Lesson 6
const JUMPS: Jump[] = [
  { key: '1', label: 'Stage picker', scene: 'WorldPickerScene' },
  { key: '2', label: 'NEW KEYS! screen (Lesson 1: F J)', scene: 'NewKeysScene', data: { step: 0 } },
  { key: '3', label: 'A song (Lesson 1, song 1)', scene: 'LessonScene', data: { step: 0, song: 0 } },
  { key: '4', label: 'A words song (Lesson 4, song 3)', scene: 'LessonScene', data: { step: 4, song: 2 } },
  { key: '5', label: 'A review (Review, song 1)', scene: 'LessonScene', data: { step: 3, song: 0 } },
  { key: '6', label: 'Boss concert (Brain Freeze)', scene: 'BossScene', data: { world: 'disco_club' } },
  { key: '7', label: 'YOU BEAT BRAIN FREEZE!', scene: 'BossDefeatedScene', data: { world: 'disco_club' } },
  { key: '8', label: 'NEW BAND MEMBER! (Dottie)', scene: 'NewMemberScene', data: { world: 'disco_club' } },
  { key: '9', label: 'Pizza Rock NEW KEYS! (Lesson 6)', scene: 'NewKeysScene', data: { step: 7 } },
  { key: '0', label: 'MEET THE BAND', scene: 'MeetBandScene', data: { from: 'TitleScene' } },
  { key: 'S', label: 'NEW SNACKIMAL! pop-up (F and J)', scene: 'SnackimalPopupScene', data: { letters: ['F', 'J'], from: 'TitleScene' } },
  { key: 'N', label: 'MY SNACKIMALS', scene: 'SnackimalsScene', data: { from: 'TitleScene' } },
  { key: 'M', label: 'MY SONG WORLD', scene: 'SongWorldScene', data: { from: 'TitleScene' } },
  { key: 'P', label: 'Play My Song (last choices)', scene: 'LessonScene', data: { custom: true } },
  { key: 'C', label: 'MAKE YOUR CHARACTER', scene: 'CharacterMakerScene', data: { from: 'TitleScene' } },
  { key: 'R', label: 'Pizza Rock BOSS FIGHT', scene: 'PizzaBossScene', data: { world: 'pizza_rock' } },
  { key: 'K', label: 'Pizza Rock: YOU BEAT BRAIN FREEZE + Slice King', scene: 'BossDefeatedScene', data: { world: 'pizza_rock' } },
  { key: 'I', label: 'Ice-Cream Disco BOSS: ice cream tower', scene: 'IceCreamBossScene', data: { world: 'ice_cream_disco' } },
  { key: 'D', label: 'Ice-Cream Disco: YOU BEAT BRAIN FREEZE + Dubstep + Rocky', scene: 'BossDefeatedScene', data: { world: 'ice_cream_disco' } },
  { key: 'F', label: 'Fruit Reggae BOSS: fruit smoothie', scene: 'FruitBossScene', data: { world: 'fruit_reggae' } },
  { key: 'G', label: 'Fruit Reggae: YOU BEAT BRAIN FREEZE + outfits + Nana Jam', scene: 'BossDefeatedScene', data: { world: 'fruit_reggae' } },
  { key: 'J', label: 'Cheese Jazz BOSS: cheese fondue', scene: 'CheeseBossScene', data: { world: 'cheese_jazz' } },
  { key: 'L', label: 'Cheese Jazz: YOU BEAT BRAIN FREEZE + trumpet + Gouda Gus', scene: 'BossDefeatedScene', data: { world: 'cheese_jazz' } },
  { key: 'A', label: 'Grand Concert Hall: Shelly joins (NEW BAND MEMBER)', scene: 'NewMemberScene', data: { world: 'grand_concert_hall', arrival: true } },
  { key: 'Z', label: 'GRAND FINALE: the whole band vs Brain Freeze (words!)', scene: 'FinaleBossScene', data: { world: 'grand_concert_hall' } },
  { key: 'O', label: 'After the finale: Brain Freeze says sorry + ice drums + joins', scene: 'BrainFreezeJoinScene' },
  { key: 'E', label: 'THE ENDING: Big Finale + YOU DID IT!', scene: 'EndingScene' },
  { key: 'U', label: 'UNLOCK EVERYTHING (saves it! whole band, prizes, worlds)', scene: 'TitleScene', unlock: true },
];

/** Add the test menu to a scene (call it only when import.meta.env.DEV). */
export function addTestJumpMenu(scene: Phaser.Scene) {
  let busy = false;
  const go = (j: Jump) => {
    if (busy) return;
    busy = true;
    // U: mark every song done and every boss beaten (for testing; Settings > Hold to start over undoes it)
    if (j.unlock) updateSave(scene, unlockAll);
    scene.scene.start(j.scene, j.data);
  };

  // The panel, drawn in screen pixels and scaled like the rest of the game
  const W = scene.scale.width;
  const H = scene.scale.height;
  const fit = Math.min(W / 1920, H / 1080);
  const panelW = 760;
  const lineH = 31;
  const panelH = 120 + JUMPS.length * lineH;
  const panel = scene.add.container(W / 2, H / 2).setScale(fit).setDepth(1000).setVisible(false);

  const g = scene.add.graphics();
  g.fillStyle(0x12082d, 0.96);
  g.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 30);
  g.lineStyle(5, 0xffd633, 1);
  g.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 30);
  panel.add(g);
  panel.add(
    scene.add
      .text(0, -panelH / 2 + 46, 'TEST JUMP (press a number)', {
        fontFamily: FONT,
        fontSize: '36px',
        fontStyle: '700',
        color: '#ffd633',
      })
      .setOrigin(0.5),
  );

  JUMPS.forEach((j, i) => {
    const y = -panelH / 2 + 110 + i * lineH;
    const t = scene.add
      .text(-panelW / 2 + 50, y, `${j.key}   ${j.label}`, {
        fontFamily: FONT,
        fontSize: '25px',
        fontStyle: '700',
        color: '#ffffff',
      })
      .setOrigin(0, 0.5);
    t.setInteractive({ useHandCursor: true });
    t.on('pointerover', () => t.setColor('#ffd633'));
    t.on('pointerout', () => t.setColor('#ffffff'));
    t.on('pointerdown', () => go(j));
    panel.add(t);
  });
  panel.add(
    scene.add
      .text(0, panelH / 2 - 30, 'T closes this menu', { fontFamily: FONT, fontSize: '22px', fontStyle: '700', color: '#b9a8e6' })
      .setOrigin(0.5),
  );

  // A small reminder in the corner that the menu exists
  scene.add
    .text(12, 8, 'Test: press T', { fontFamily: FONT, fontSize: `${Math.round(22 * fit)}px`, fontStyle: '700', color: '#ffd633' })
    .setDepth(1000)
    .setAlpha(0.8);

  const kb = scene.input.keyboard;
  kb?.on('keydown-T', () => panel.setVisible(!panel.visible));
  kb?.on('keydown-B', () => go(JUMPS[5]));
  kb?.on('keydown', (e: KeyboardEvent) => {
    if (!panel.visible) return;
    const j = JUMPS.find((x) => x.key === e.key.toUpperCase());
    if (j) go(j);
  });
}
