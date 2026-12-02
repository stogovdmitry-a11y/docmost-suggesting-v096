# Page access (Docmost 0.96.0)

This custom implementation lives in the AGPL core. It does not enable or copy
the separately licensed Enterprise page-permission implementation.

## Behavior

- Share > Access replaces the unavailable page-access panel. Publish retains
  the existing public-sharing functionality.
- Open pages follow space roles. Restricted pages admit only explicitly listed
  users and members of listed groups. Roles are Can view and Can edit. Removing
  an entry removes that grant; it is not an explicit deny overriding other grants.
- Access also requires space membership and permission on every restricted
  ancestor. Page roles cannot elevate the user's space role.
- The restriction creator receives writer access. Direct access edits cannot
  remove the last effective writer. Membership edits elsewhere have the
  limitation described below.
- Rights are checked on the server. Permission-result caching is removed to
  avoid retaining old grants. Live document sessions are closed on relevant
  access and membership changes; authorized editors reconnect and authenticate.
- Restricted content is filtered from search, sidebar, sharing, history,
  attachments and export paths. Previously issued public attachment tokens are
  rejected when their page or an ancestor is restricted.

The implementation reuses the existing page_access and page_permissions tables
in 0.96.0 and adds no migration. Existing suggestions and their table are retained.

## Verification

Server and client builds passed in the isolated 0.96.0 environment. HTTP checks
covered individual and group grants, inherited restrictions, reader role caps,
revocation, last-writer protection, simultaneous permission changes, search,
public share metadata, history, attachment download and export. Live-editor
checks covered revoked members and reconnection of authorized editors, including
two app instances using Redis. The runtime candidate passed the same smoke checks.

The expanded Jest selection had 76 passing tests and four failing scaffold tests
for group/space controllers and services. The same four dependency-resolution
failures reproduced on the unchanged baseline. These results are not a complete
security audit or a load test.

## Limits and operations

- Subsequent group/space membership changes can leave an already restricted
  page without an effective editor. They do not enforce the same last-writer
  invariant as the page-access editor.
- Removing a group/workspace member reconnects open editors in the workspace;
  space role changes reconnect editors in the space. Large workspaces may see
  extra database work and reconnects. Redis failure and in-flight revocation
  behavior require further operational assessment.
- Test backup restoration and rollback before deployment. Keep matching source
  and notices available to network users. See SOURCE_ACCESS.md for reconstruction.
