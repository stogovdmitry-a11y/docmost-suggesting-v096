# Page access (Docmost 0.96.0)

This custom implementation lives in the AGPL core. It does not enable or copy
the separately licensed Enterprise page-permission implementation.

## Behavior

- Share > Access replaces the unavailable page-access panel. Publish retains
  the existing public-sharing functionality.
- Inherit from parent is the default: use the nearest ancestor's own rule, or
  space permissions when none exists. Open and Restricted each end inheritance;
  descendants inherit that rule unless they have an own rule.
- Open pages follow space roles. Restricted pages admit only explicitly listed
  users and members of listed groups. Roles are Can view and Can edit. Removing
  an entry removes that grant; it is not an explicit deny overriding other grants.
- Access also requires space membership. An explicit child rule replaces its
  ancestors' rules; it does not grant access to those ancestors. Page roles
  cannot elevate the user's space role. Accessible pages below an inaccessible
  parent appear as sidebar roots for that viewer; hidden parent titles are
  filtered from breadcrumbs.
- The restriction creator receives writer access. Direct access edits cannot
  remove the last effective writer. Membership edits elsewhere have the
  limitation described below.
- Rights are checked on the server. Permission-result caching is removed to
  avoid retaining old grants. Live document sessions are closed on relevant
  access and membership changes; authorized editors reconnect and authenticate.
- Restricted content is filtered from search, sidebar, sharing, history,
  attachments and export paths. Previously issued public attachment tokens are
  rejected when their page or an ancestor is restricted, unless that attachment's
  owner page has an active explicit single-page public exception.

Publish can explicitly open just one page inside a restricted branch. This does
not publish parents, siblings or children. New links exclude sub-pages by default;
sub-page inclusion is disabled for restricted-page exceptions. Ordinary links
outside restricted branches can still include unrestricted descendants. Public
synced blocks require independent public access to the source page.

The implementation reuses the existing page_access and page_permissions tables
in 0.96.0. The additive 20261203T001000-explicit-page-publication migration adds
shares.allow_restricted_page with default false. Old links blocked by restrictions
remain blocked until deliberately republished. Existing suggestions and their
table are retained.

## Verification

Server and client builds passed in the isolated 0.96.0 environment. HTTP checks
covered individual and group grants, inherited restrictions, reader role caps,
revocation, last-writer protection, simultaneous permission changes, search,
public share metadata, history, attachment download and export. Live-editor
checks covered revoked members and reconnection of authorized editors, including
two app instances using Redis. The runtime candidate passed the same smoke checks.

The inheritance update also passed Open/Restricted overrides, resetting inheritance,
filtered sidebar/breadcrumbs, single-page publication, rejection of descendant
publication, public search/tree scope, attachment revocation, old-link republishing,
ordinary subtree sharing and suggestions (create/list/reject plus access revocation).
Live tests covered resetting inheritance across two instances using Redis. The
focused Jest selection had 39 passing tests and two existing SearchService/PageService
scaffold failures caused by missing Nest providers; both failures reproduced on
the unchanged baseline. These results are not a complete security audit or load test.

## Limits and operations

- Subsequent group/space membership changes can leave an already restricted
  page without an effective editor. They do not enforce the same last-writer
  invariant as the page-access editor.
- Existing explicit restricted child lists now replace ancestor restrictions.
  Review those lists when upgrading; a listed child member may gain access to
  that child while the ancestor remains closed.
- Removing a group/workspace member reconnects open editors in the workspace;
  space role changes reconnect editors in the space. Large workspaces may see
  extra database work and reconnects. Redis failure and in-flight revocation
  behavior require further operational assessment.
- Test backup restoration and rollback before deployment. Keep matching source
  and notices available to network users. See SOURCE_ACCESS.md for reconstruction.
- An image-only rollback cannot handle the new migration ledger entry. Restore
  the pre-update database or explicitly revert the migration and its ledger while
  stopped. Old code treats new Open rows as restricted and may hide those pages.
