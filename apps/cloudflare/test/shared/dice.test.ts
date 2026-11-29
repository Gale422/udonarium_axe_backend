import { afterEach, describe, expect, it, vi } from 'vitest';

import { WorkerLoader, loadGameSystem, unwrapDefault } from '../../src/core/dice/bcdice.js';
import { SharedFaces, encodeDetail, rollLine } from '../../src/core/dice/roll.js';
import type { Rolled } from '../../src/core/dice/roll.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('rollLine', () => {
  it('rolls a command and writes the line as Axe does', async () => {
    expect(await rollLine('DiceBot', '1d1')).toEqual({
      text: 'DiceBot : (1D1) → 1',
      secret: false,
      dicebot: JSON.stringify({
        system: 'DiceBot',
        faces: [{ sides: 1, value: 1, kind: 'normal' }],
        outcome: '',
      }),
    });
  });

  it('turns a leading count into a repeat, one roll to a line', async () => {
    const rolled = await rollLine('DiceBot', '2 1d1');
    expect(rolled?.text).toBe('DiceBot : #1 (1D1) → 1\n#2 (1D1) → 1');
  });

  it('breaks a long chain of steps onto lines of their own', async () => {
    const rolled = await rollLine('DiceBot', '1d1+1d1>=1');
    expect(rolled?.text).toBe('DiceBot : (1D1+1D1>=1)\n→ 1[1]+1[1]\n→ 2\n→ 成功');
  });

  it('marks a secret roll', async () => {
    expect((await rollLine('DiceBot', 's1d1'))?.secret).toBe(true);
  });

  it('rolls under the system named, and under the plain dice bot for one it does not know', async () => {
    const cthulhu = await rollLine('Cthulhu7th', 'CC<=100');
    const unknown = await rollLine('NoSuchSystem', '1d1');

    expect(cthulhu?.text).toMatch(/^Cthulhu7th : /);
    // Even with a skill of 100, a roll of 100 is a fumble. Whichever it is, it shows that the system
    // judged the roll.
    expect(JSON.parse(cthulhu?.dicebot as string).outcome).toMatch(/success|critical|fumble/);
    expect(unknown?.text).toBe('DiceBot : (1D1) → 1');
  });

  it.each(['hello', '', '0 1d6'])('leaves %j unrolled', async (text) => {
    expect(await rollLine('DiceBot', text)).toBeNull();
  });

  it('leaves a line the system does not take, or one that breaks it', async () => {
    const system = await loadGameSystem('DiceBot');
    const evaluate = vi.spyOn((system as NonNullable<typeof system>).prototype, 'eval');

    evaluate.mockReturnValueOnce(null);
    const nothing = await rollLine('DiceBot', '1d6');
    evaluate.mockImplementationOnce(() => {
      throw new Error('broken');
    });
    const broken = await rollLine('DiceBot', '1d6');

    expect([nothing, broken]).toEqual([null, null]);
  });
});

/** The faces a roll's dice showed, in turn, as its dicebot holds them. */
const facesOf = (rolled: Rolled | null) =>
  (JSON.parse((rolled as Rolled).dicebot) as { faces: { sides: number; value: number }[] }).faces.map(
    ({ sides, value }) => [sides, value]
  );

describe('SharedFaces', () => {
  /** A die thrower giving the faces listed, in turn, and counting how many it threw. */
  const thrower = (faces: number[]) => {
    const thrown: number[] = [];
    return {
      thrown,
      throw: (sides: number) => {
        const face = faces[thrown.length] ?? sides;
        thrown.push(sides);
        return face;
      },
    };
  };

  it('shows every roll after the first the faces the first threw, in turn, throwing none afresh', () => {
    const faces = new SharedFaces();
    const dice = thrower([3, 4]);

    const first = faces.forRoll(dice.throw);
    expect([first(6), first(6)]).toEqual([3, 4]);
    const second = faces.forRoll(dice.throw);
    expect([second(6), second(6)]).toEqual([3, 4]);
    expect(dice.thrown).toHaveLength(2);
  });

  it('throws afresh a die of other sides than the one thrown at its turn, and keeps the first’s face', () => {
    const faces = new SharedFaces();
    const dice = thrower([3, 17, 5]);
    const first = faces.forRoll(dice.throw);
    first(6);

    const second = faces.forRoll(dice.throw);
    expect(second(20)).toBe(17);
    const third = faces.forRoll(dice.throw);
    expect(third(6)).toBe(3);
  });

  it('keeps a die thrown past the end of what was thrown, for the rolls after to show', () => {
    const faces = new SharedFaces();
    const dice = thrower([2, 6, 1]);
    faces.forRoll(dice.throw)(6);

    const longer = faces.forRoll(dice.throw);
    expect([longer(6), longer(6)]).toEqual([2, 6]);
    const after = faces.forRoll(dice.throw);
    expect([after(6), after(6), after(6)]).toEqual([2, 6, 1]);
    expect(dice.thrown).toHaveLength(3);
  });

  it('carries the faces from one line BCDice rolls to the next, each worked out with its own numbers', async () => {
    const faces = new SharedFaces();

    const first = await rollLine('SwordWorld2.5', '2d6+5', faces);
    const second = await rollLine('SwordWorld2.5', '2d6+6', faces);
    // A longer line shows the faces thrown so far, and keeps the die past them for the lines after.
    const longer = await rollLine('DiceBot', '3d6', faces);
    const after = await rollLine('DiceBot', '3d6', faces);
    // A die of other sides is thrown afresh, and the faces kept stay as they were.
    await rollLine('DiceBot', '1d100', faces);
    const last = await rollLine('DiceBot', '2d6', faces);

    const total = facesOf(first).reduce((sum, [, value]) => sum + value, 0);
    expect(first?.text).toContain(`→ ${total + 5}`);
    expect(second?.text).toContain(`→ ${total + 6}`);
    expect(facesOf(second)).toEqual(facesOf(first));
    expect(facesOf(longer).slice(0, 2)).toEqual(facesOf(first));
    expect(facesOf(after)).toEqual(facesOf(longer));
    expect(facesOf(last)).toEqual(facesOf(first));
  });
});

describe('encodeDetail', () => {
  it('reads the older form of the dice, and the strongest outcome', () => {
    const detail = encodeDetail('Old', {
      text: '',
      secret: false,
      rands: [
        [3, 6],
        [0, 0],
      ],
      success: true,
      critical: true,
    });
    expect(JSON.parse(detail)).toEqual({
      system: 'Old',
      faces: [{ sides: 6, value: 3, kind: 'normal' }],
      outcome: 'critical',
    });
  });

  it.each([
    [{ fumble: true, failure: true }, 'fumble'],
    [{ success: true }, 'success'],
    [{ failure: true }, 'failure'],
  ])('names %o as %s', (flags, outcome) => {
    expect(JSON.parse(encodeDetail('S', { text: '', secret: false, ...flags })).outcome).toBe(outcome);
  });

  it('writes nothing when there are no dice and no outcome', () => {
    expect(
      encodeDetail('S', {
        text: '',
        secret: false,
        detailedRands: [{ value: 'x' as unknown as number }],
      })
    ).toBe('');
  });
});

describe('the BCDice loader', () => {
  it('takes the default out of a CommonJS module either way it was bundled', () => {
    const value = { name: 'loader' };
    expect(unwrapDefault({ default: value })).toBe(value);
    expect(unwrapDefault({ default: { default: value } })).toBe(value);
  });

  it('refuses a system or a translation it has no importer for', async () => {
    const loader = new WorkerLoader();
    await expect(loader.dynamicImport('Nope')).rejects.toThrow('no game system Nope');
    await expect(loader.dynamicImportI18n('Nope', 'ja_jp')).rejects.toThrow('no translation');
  });

  it('hands over a translation however the JSON module was shaped', async () => {
    const loader = new WorkerLoader();
    const translation = await loader.dynamicImportI18n('Cthulhu', 'ja_jp');
    expect(translation).toEqual(expect.any(Object));
  });
});
