import { parseMentions } from './parse-mentions';

describe('parseMentions', () => {
  it('returns an empty array for empty or null bodies', () => {
    expect(parseMentions('')).toEqual([]);
    expect(parseMentions(null as unknown as string)).toEqual([]);
  });

  it('extracts one UUID per mention token', () => {
    const body = 'Hey @[Alice](11111111-1111-1111-1111-111111111111), please review.';
    expect(parseMentions(body)).toEqual(['11111111-1111-1111-1111-111111111111']);
  });

  it('dedupes repeated mentions of the same user', () => {
    const uuid = '22222222-2222-2222-2222-222222222222';
    const body = `@[Bob](${uuid}) @[Bob](${uuid})`;
    expect(parseMentions(body)).toEqual([uuid]);
  });

  it('returns multiple distinct UUIDs in order of first occurrence', () => {
    const a = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const b = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    const body = `ping @[A](${a}) and @[B](${b}) and then @[A again](${a})`;
    expect(parseMentions(body)).toEqual([a, b]);
  });

  it('ignores plain @handle patterns', () => {
    expect(parseMentions('hi @alice, do @bob or @charlie care?')).toEqual([]);
  });

  it('ignores malformed tokens (missing UUID, non-uuid id)', () => {
    expect(parseMentions('@[A]() and @[B](not-a-uuid)')).toEqual([]);
  });
});
