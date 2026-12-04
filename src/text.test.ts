import { unbroken } from '@/text';

describe('unbroken', () => {
  it('swaps every space for one a line can’t break at', () => {
    const set = unbroken('60 kg × 8');

    expect(set).toHaveLength(9);
    expect(set).not.toContain(' ');
    expect(set.split(String.fromCharCode(0xa0))).toEqual(['60', 'kg', '×', '8']);
  });

  it('leaves text without spaces as it is', () => {
    expect(unbroken('Bodyweight')).toBe('Bodyweight');
  });
});
