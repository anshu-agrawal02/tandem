const RANK = { viewer: 1, editor: 2, owner: 3 };

const MIN_ROLE = {
  'board:view': 'viewer',
  'comment:read': 'viewer',
  'column:write': 'editor',
  'card:write': 'editor',
  'comment:write': 'editor',
  'board:update': 'owner',
  'board:delete': 'owner',
  'member:manage': 'owner',
};

function can(role, action) {
  const min = MIN_ROLE[action];
  if (!min) throw new Error(`Unknown action: ${action}`); // a typo must never silently allow
  return Boolean(role) && RANK[role] >= RANK[min];
}

module.exports = { can };