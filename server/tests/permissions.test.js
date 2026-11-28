const { can } = require('../src/modules/boards/permissions');

describe('can(role, action)', () => {
  it.each([
    ['owner', 'board:delete', true],
    ['editor', 'board:delete', false],
    ['viewer', 'board:delete', false],
    ['owner', 'card:write', true],
    ['editor', 'card:write', true],
    ['viewer', 'card:write', false],
    ['viewer', 'board:view', true],
    ['editor', 'member:manage', false],
    [undefined, 'board:view', false],
  ])('%s + %s -> %s', (role, action, expected) => {
    expect(can(role, action)).toBe(expected);
  });

  it('throws on an unknown action instead of allowing it', () => {
    expect(() => can('owner', 'card:typo')).toThrow();
  });
});