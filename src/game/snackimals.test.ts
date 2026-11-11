import { describe, expect, it } from 'vitest';
import { COURSE, SONGS_PER_STEP } from './newKeys';
import { emptySave, recordSong, type SaveData } from './save';
import { SNACKIMALS, cleanName, earnedLetters, newlyEarned, nicknameOf, setNickname, snackimalOf } from './snackimals';

function finishStep(save: SaveData, step: number): SaveData {
  let s = save;
  for (let song = 0; song < SONGS_PER_STEP; song++) s = recordSong(s, step, song, 3);
  return s;
}

describe('snackimals', () => {
  it('there are 26, one for every letter, with matching file names', () => {
    expect(SNACKIMALS).toHaveLength(26);
    expect(new Set(SNACKIMALS.map((s) => s.letter)).size).toBe(26);
    expect(snackimalOf('f')?.file).toBe('F_french_fry_fox');
    expect(snackimalOf('X')?.file).toBe('X_x_ray_fish');
    expect(snackimalOf('C')?.file).toBe('C_chocolate_chip_chimpanzee');
  });

  it('a new game has no Snackimals', () => {
    expect(earnedLetters(emptySave())).toEqual([]);
  });

  it('finishing Lesson 1 earns F and J, but only after all 3 songs', () => {
    let s = recordSong(emptySave(), 0, 0, 3);
    s = recordSong(s, 0, 1, 3);
    expect(earnedLetters(s)).toEqual([]);
    const done = recordSong(s, 0, 2, 3);
    expect(earnedLetters(done)).toEqual(['F', 'J']);
    expect(newlyEarned(s, done)).toEqual(['F', 'J']);
  });

  it('review lessons do not earn Snackimals, and replaying earns nothing new', () => {
    const reviewStep = COURSE.findIndex((st) => st.kind === 'review');
    const s = finishStep(emptySave(), reviewStep);
    expect(earnedLetters(s)).toEqual([]);
    const l1 = finishStep(emptySave(), 0);
    expect(newlyEarned(l1, finishStep(l1, 0))).toEqual([]);
  });

  it('the whole course earns all 26', () => {
    let s = emptySave();
    COURSE.forEach((_, i) => (s = finishStep(s, i)));
    expect(new Set(earnedLetters(s)).size).toBe(26);
  });

  it('names are tidied: letters and spaces, capitals, 10 at most', () => {
    expect(cleanName('foxy')).toBe('Foxy');
    expect(cleanName('mr  fry 99!')).toBe('Mr Fry ');
    expect(cleanName('  super duper long name')).toBe('Super Dupe');
  });

  it('nicknames are saved and can be removed', () => {
    const s = setNickname(emptySave(), 'f', 'foxy');
    expect(nicknameOf(s, 'F')).toBe('Foxy');
    expect(nicknameOf(setNickname(s, 'F', '   '), 'F')).toBeUndefined();
  });
});
