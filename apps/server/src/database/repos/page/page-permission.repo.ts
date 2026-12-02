import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { dbOrTx } from '@docmost/db/utils';
import {
  InsertablePageAccess,
  InsertablePagePermission,
  PageAccess,
  PagePermission,
} from '@docmost/db/types/entity.types';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';
import { sql } from 'kysely';
import { GroupRepo } from '@docmost/db/repos/group/group.repo';
import {
  CursorPaginationResult,
  executeWithCursorPagination,
} from '@docmost/db/pagination/cursor-pagination';
import { PagePermissionMember } from './types/page-permission.types';

export { PagePermissionMember } from './types/page-permission.types';

@Injectable()
export class PagePermissionRepo {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly groupRepo: GroupRepo,
  ) {}

  async findPageAccessByPageId(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<PageAccess | undefined> {
    const db = dbOrTx(this.db, trx);
    return db
      .selectFrom('pageAccess')
      .selectAll()
      .where('pageId', '=', pageId)
      .executeTakeFirst();
  }

  async insertPageAccess(
    data: InsertablePageAccess,
    trx?: KyselyTransaction,
  ): Promise<PageAccess> {
    const db = dbOrTx(this.db, trx);
    return db
      .insertInto('pageAccess')
      .values(data)
      .returningAll()
      .executeTakeFirst();
  }

  async deletePageAccess(
    pageId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    const db = dbOrTx(this.db, trx);
    await db.deleteFrom('pageAccess').where('pageId', '=', pageId).execute();
  }

  async insertPagePermissions(
    permissions: InsertablePagePermission[],
    trx?: KyselyTransaction,
  ): Promise<void> {
    if (permissions.length === 0) return;
    const db = dbOrTx(this.db, trx);
    await db.insertInto('pagePermissions').values(permissions).execute();
  }

  async findPagePermissionByUserId(
    pageAccessId: string,
    userId: string,
    trx?: KyselyTransaction,
  ): Promise<PagePermission | undefined> {
    const db = dbOrTx(this.db, trx);
    return db
      .selectFrom('pagePermissions')
      .selectAll()
      .where('pageAccessId', '=', pageAccessId)
      .where('userId', '=', userId)
      .executeTakeFirst();
  }

  async findPagePermissionByGroupId(
    pageAccessId: string,
    groupId: string,
    trx?: KyselyTransaction,
  ): Promise<PagePermission | undefined> {
    const db = dbOrTx(this.db, trx);
    return db
      .selectFrom('pagePermissions')
      .selectAll()
      .where('pageAccessId', '=', pageAccessId)
      .where('groupId', '=', groupId)
      .executeTakeFirst();
  }

  async deletePagePermissionByUserId(
    pageAccessId: string,
    userId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    const db = dbOrTx(this.db, trx);
    await db
      .deleteFrom('pagePermissions')
      .where('pageAccessId', '=', pageAccessId)
      .where('userId', '=', userId)
      .execute();
  }

  async deletePagePermissionByGroupId(
    pageAccessId: string,
    groupId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    const db = dbOrTx(this.db, trx);
    await db
      .deleteFrom('pagePermissions')
      .where('pageAccessId', '=', pageAccessId)
      .where('groupId', '=', groupId)
      .execute();
  }

  async deletePagePermissionsByUserIds(
    pageAccessId: string,
    userIds: string[],
    trx?: KyselyTransaction,
  ): Promise<void> {
    if (userIds.length === 0) return;
    const db = dbOrTx(this.db, trx);
    await db
      .deleteFrom('pagePermissions')
      .where('pageAccessId', '=', pageAccessId)
      .where('userId', 'in', userIds)
      .execute();
  }

  async deletePagePermissionsByGroupIds(
    pageAccessId: string,
    groupIds: string[],
    trx?: KyselyTransaction,
  ): Promise<void> {
    if (groupIds.length === 0) return;
    const db = dbOrTx(this.db, trx);
    await db
      .deleteFrom('pagePermissions')
      .where('pageAccessId', '=', pageAccessId)
      .where('groupId', 'in', groupIds)
      .execute();
  }

  async updatePagePermissionRole(
    pageAccessId: string,
    role: string,
    opts: { userId?: string; groupId?: string },
    trx?: KyselyTransaction,
  ): Promise<void> {
    const db = dbOrTx(this.db, trx);
    let query = db
      .updateTable('pagePermissions')
      .set({ role, updatedAt: new Date() })
      .where('pageAccessId', '=', pageAccessId);

    if (opts.userId) {
      query = query.where('userId', '=', opts.userId);
    } else if (opts.groupId) {
      query = query.where('groupId', '=', opts.groupId);
    }

    await query.execute();
  }

  async countWritersByPageAccessId(
    pageAccessId: string,
    opts?: { trx?: KyselyTransaction },
  ): Promise<number> {
    const db = dbOrTx(this.db, opts?.trx);
    const result = await db
      .selectFrom('pagePermissions')
      .select((eb) => eb.fn.count('id').as('count'))
      .where('pageAccessId', '=', pageAccessId)
      .where('role', '=', 'writer')
      .executeTakeFirst();
    return Number(result?.count ?? 0);
  }

  async getPagePermissionsPaginated(
    pageAccessId: string,
    pagination: PaginationOptions,
  ): Promise<CursorPaginationResult<PagePermissionMember>> {
    let baseQuery = this.db
      .selectFrom('pagePermissions')
      .leftJoin('users', 'users.id', 'pagePermissions.userId')
      .leftJoin('groups', 'groups.id', 'pagePermissions.groupId')
      .select([
        'pagePermissions.id',
        'pagePermissions.role',
        'pagePermissions.createdAt',
        'users.id as userId',
        'users.name as userName',
        'users.avatarUrl as userAvatarUrl',
        'users.email as userEmail',
        'groups.id as groupId',
        'groups.name as groupName',
        'groups.isDefault as groupIsDefault',
      ])
      .select((eb) => this.groupRepo.withMemberCount(eb))
      .select((eb) =>
        eb
          .case()
          .when('groups.id', 'is not', null)
          .then(1)
          .else(0)
          .end()
          .as('isGroup'),
      )
      .where('pageAccessId', '=', pageAccessId);

    if (pagination.query) {
      baseQuery = baseQuery.where((eb) =>
        eb(
          sql`f_unaccent(users.name)`,
          'ilike',
          sql`f_unaccent(${'%' + pagination.query + '%'})`,
        )
          .or(
            sql`users.email`,
            'ilike',
            sql`f_unaccent(${'%' + pagination.query + '%'})`,
          )
          .or(
            sql`f_unaccent(groups.name)`,
            'ilike',
            sql`f_unaccent(${'%' + pagination.query + '%'})`,
          ),
      );
    }

    const query = this.db.selectFrom(baseQuery.as('sub')).selectAll('sub');
    const result = await executeWithCursorPagination(query, {
      perPage: pagination.limit,
      cursor: pagination.cursor,
      beforeCursor: pagination.beforeCursor,
      fields: [
        { expression: 'sub.isGroup', direction: 'desc', key: 'isGroup' },
        { expression: 'sub.id', direction: 'asc', key: 'id' },
      ],
      parseCursor: (cursor) => ({
        isGroup: parseInt(cursor.isGroup, 10),
        id: cursor.id,
      }),
    });

    const items: PagePermissionMember[] = result.items.map((member) => {
      if (member.userId) {
        return {
          id: member.userId,
          name: member.userName,
          email: member.userEmail,
          avatarUrl: member.userAvatarUrl,
          type: 'user' as const,
          role: member.role,
          createdAt: member.createdAt,
        };
      } else {
        return {
          id: member.groupId,
          name: member.groupName,
          memberCount: member.memberCount as number,
          isDefault: member.groupIsDefault,
          type: 'group' as const,
          role: member.role,
          createdAt: member.createdAt,
        };
      }
    });

    return { items, meta: result.meta };
  }

  async getUserPagePermission(
    userId: string,
    pageId: string,
  ): Promise<{ role: string } | undefined> {
    const result = await this.db
      .selectFrom('pageAccess')
      .innerJoin(
        'pagePermissions',
        'pagePermissions.pageAccessId',
        'pageAccess.id',
      )
      .select(['pagePermissions.role'])
      .where('pageAccess.pageId', '=', pageId)
      .where('pagePermissions.userId', '=', userId)
      .unionAll(
        this.db
          .selectFrom('pageAccess')
          .innerJoin(
            'pagePermissions',
            'pagePermissions.pageAccessId',
            'pageAccess.id',
          )
          .innerJoin(
            'groupUsers',
            'groupUsers.groupId',
            'pagePermissions.groupId',
          )
          .select(['pagePermissions.role'])
          .where('pageAccess.pageId', '=', pageId)
          .where('groupUsers.userId', '=', userId),
      )
      .executeTakeFirst();

    return result;
  }

  /** Nearest explicit rule. Missing row means inherit; an open row ends inheritance. */
  async findEffectivePageAccess(pageId: string, excludeSelf = false) {
    const result = await sql<{
      pageAccessId: string;
      pageId: string;
      accessLevel: string;
      depth: number;
    }>`
      WITH RECURSIVE ancestors AS (
        SELECT id, parent_page_id, 0 AS depth FROM pages WHERE id = ${pageId}::uuid
        UNION ALL
        SELECT p.id, p.parent_page_id, a.depth + 1
        FROM pages p JOIN ancestors a ON a.parent_page_id = p.id
      )
      SELECT pa.id AS "pageAccessId", pa.page_id AS "pageId",
             pa.access_level AS "accessLevel", a.depth
      FROM ancestors a JOIN page_access pa ON pa.page_id = a.id
      WHERE a.depth >= ${excludeSelf ? 1 : 0}
      ORDER BY a.depth LIMIT 1
    `.execute(this.db);
    return result.rows[0];
  }

  /** All internal access surfaces use the same nearest-rule calculation. Space roles
   * are checked by the caller and can never be elevated by a page rule. */
  private async accessLevels(
    pageIds: string[],
    userId: string,
    trx?: KyselyTransaction,
  ) {
    if (!pageIds.length) return [];
    const result = await sql<{
      id: string;
      hasDirectRestriction: boolean;
      hasInheritedRestriction: boolean;
      hasAnyRestriction: boolean;
      canAccess: boolean;
      canEdit: boolean;
    }>`
      WITH RECURSIVE ancestors AS (
        SELECT id AS page_id, id AS ancestor_id, parent_page_id, 0 AS depth
        FROM pages WHERE id = ANY(${pageIds}::uuid[])
        UNION ALL
        SELECT a.page_id, p.id, p.parent_page_id, a.depth + 1
        FROM pages p JOIN ancestors a ON a.parent_page_id = p.id
        WHERE NOT EXISTS (SELECT 1 FROM page_access stop WHERE stop.page_id = a.ancestor_id)
      )
      SELECT p.id,
        COALESCE(pa.access_level <> 'open' AND a.depth = 0, false) AS "hasDirectRestriction",
        COALESCE(pa.access_level <> 'open' AND a.depth > 0, false) AS "hasInheritedRestriction",
        COALESCE(pa.access_level <> 'open', false) AS "hasAnyRestriction",
        (pa.id IS NULL OR pa.access_level = 'open' OR rights.can_read) AS "canAccess",
        (pa.id IS NULL OR pa.access_level = 'open' OR rights.can_write) AS "canEdit"
      FROM pages p
      LEFT JOIN ancestors a ON a.page_id = p.id
        AND EXISTS (SELECT 1 FROM page_access rule WHERE rule.page_id = a.ancestor_id)
      LEFT JOIN page_access pa ON pa.page_id = a.ancestor_id
      LEFT JOIN LATERAL (
        SELECT count(*) > 0 AS can_read,
               COALESCE(bool_or(pp.role = 'writer'), false) AS can_write
        FROM page_permissions pp WHERE pp.page_access_id = pa.id AND (
          pp.user_id = ${userId}::uuid OR pp.group_id IN (
            SELECT group_id FROM group_users WHERE user_id = ${userId}::uuid
          )
        )
      ) rights ON true
      WHERE p.id = ANY(${pageIds}::uuid[])
    `.execute(dbOrTx(this.db, trx));
    return result.rows;
  }

  async canUserAccessPage(
    userId: string,
    pageId: string,
    trx?: KyselyTransaction,
  ) {
    return (await this.canUserEditPage(userId, pageId, trx)).canAccess;
  }

  async canUserEditPage(
    userId: string,
    pageId: string,
    trx?: KyselyTransaction,
  ) {
    const row = (await this.accessLevels([pageId], userId, trx))[0];
    return {
      hasAnyRestriction: row?.hasAnyRestriction ?? false,
      canAccess: row?.canAccess ?? false,
      canEdit: row?.canEdit ?? false,
    };
  }

  async getUserPageAccessLevel(userId: string, pageId: string) {
    const row = (await this.accessLevels([pageId], userId))[0];
    return {
      hasDirectRestriction: row?.hasDirectRestriction ?? false,
      hasInheritedRestriction: row?.hasInheritedRestriction ?? false,
      hasAnyRestriction: row?.hasAnyRestriction ?? false,
      canAccess: row?.canAccess ?? false,
      canEdit: row?.canEdit ?? false,
    };
  }

  async filterAccessiblePageIds(opts: {
    pageIds: string[];
    userId: string;
    spaceId?: string;
  }) {
    return (await this.accessLevels(opts.pageIds, opts.userId))
      .filter((row) => row.canAccess)
      .map((row) => row.id);
  }

  async filterAccessiblePageIdsWithPermissions(
    pageIds: string[],
    userId: string,
  ) {
    return (await this.accessLevels(pageIds, userId))
      .filter((row) => row.canAccess)
      .map((row) => ({ id: row.id, canEdit: row.canEdit }));
  }

  /**
   * Check if a page or any of its ancestors has restrictions.
   * Public sharing treats a physical restriction anywhere in the branch as a barrier,
   * even when a child has an internal open rule. Internal ACLs use accessLevels instead.
   */
  async hasRestrictedAncestor(pageId: string): Promise<boolean> {
    const result = await this.db
      .withRecursive('ancestors', (qb) =>
        qb
          .selectFrom('pages')
          .select(['pages.id as ancestorId', 'pages.parentPageId'])
          .where('pages.id', '=', pageId)
          .unionAll((eb) =>
            eb
              .selectFrom('pages')
              .innerJoin('ancestors', 'ancestors.parentPageId', 'pages.id')
              .select(['pages.id as ancestorId', 'pages.parentPageId']),
          ),
      )
      .selectFrom('ancestors')
      .innerJoin('pageAccess', 'pageAccess.pageId', 'ancestors.ancestorId')
      .select('pageAccess.id')
      .where('pageAccess.accessLevel', '<>', 'open')
      .executeTakeFirst();

    return !!result;
  }

  /**
   * Check if any page in a space has restrictions.
   * Used as a quick check to skip heavy permission filtering when no restrictions exist.
   */
  async hasRestrictedPagesInSpace(spaceId: string): Promise<boolean> {
    const result = await this.db
      .selectNoFrom((eb) =>
        eb
          .exists(
            eb
              .selectFrom('pageAccess')
              .select(sql`1`.as('one'))
              .where('pageAccess.spaceId', '=', spaceId)
              .where('pageAccess.accessLevel', '<>', 'open'),
          )
          .as('exists'),
      )
      .executeTakeFirst();

    return Boolean(result?.exists);
  }

  /** Independent visible pages below an inaccessible parent appear as sidebar roots. */
  async getDetachedAccessiblePageIds(spaceId: string, userId: string) {
    const candidates = await this.db
      .selectFrom('pages')
      .innerJoin('pageAccess', 'pageAccess.pageId', 'pages.id')
      .select(['pages.id', 'pages.parentPageId'])
      .where('pages.spaceId', '=', spaceId)
      .where('pages.deletedAt', 'is', null)
      .where('pages.parentPageId', 'is not', null)
      .execute();
    const accessible = new Set(
      await this.filterAccessiblePageIds({
        pageIds: [
          ...new Set(candidates.flatMap((p) => [p.id, p.parentPageId])),
        ],
        userId,
      }),
    );
    return candidates
      .filter((p) => accessible.has(p.id) && !accessible.has(p.parentPageId))
      .map((p) => p.id);
  }

  async getParentIdsWithAccessibleChildren(
    parentIds: string[],
    userId: string,
  ) {
    if (!parentIds.length) return [];
    const children = await this.db
      .selectFrom('pages')
      .select(['id', 'parentPageId'])
      .where('parentPageId', 'in', parentIds)
      .where('deletedAt', 'is', null)
      .execute();
    const accessible = new Set(
      await this.filterAccessiblePageIds({
        pageIds: children.map((child) => child.id),
        userId,
      }),
    );
    return [
      ...new Set(
        children
          .filter((child) => accessible.has(child.id))
          .map((child) => child.parentPageId),
      ),
    ];
  }

  /**
   * Get all page IDs within a subtree that are restricted OR are descendants of restricted pages.
   * Used to filter pages from public shares - if a page is restricted, it and all its
   * children should be hidden.
   */
  async getRestrictedSubtreeIds(rootPageId: string): Promise<string[]> {
    const results = await this.db
      .withRecursive('descendants', (qb) =>
        qb
          .selectFrom('pages')
          .select(['pages.id as descendantId', 'pages.parentPageId'])
          .where('pages.id', '=', rootPageId)
          .unionAll((eb) =>
            eb
              .selectFrom('pages')
              .innerJoin(
                'descendants',
                'descendants.descendantId',
                'pages.parentPageId',
              )
              .select(['pages.id as descendantId', 'pages.parentPageId'])
              .where('pages.deletedAt', 'is', null),
          ),
      )
      .withRecursive('descendantAncestors', (qb) =>
        qb
          .selectFrom('descendants')
          .innerJoin('pages', 'pages.id', 'descendants.descendantId')
          .select([
            'descendants.descendantId',
            'pages.id as ancestorId',
            'pages.parentPageId as ancestorParentId',
          ])
          .unionAll((eb) =>
            eb
              .selectFrom('pages')
              .innerJoin(
                'descendantAncestors',
                'descendantAncestors.ancestorParentId',
                'pages.id',
              )
              .select([
                'descendantAncestors.descendantId',
                'pages.id as ancestorId',
                'pages.parentPageId as ancestorParentId',
              ]),
          ),
      )
      .selectFrom('descendantAncestors')
      .innerJoin(
        'pageAccess',
        'pageAccess.pageId',
        'descendantAncestors.ancestorId',
      )
      .where('pageAccess.accessLevel', '<>', 'open')
      .select('descendantAncestors.descendantId')
      .distinct()
      .execute();

    return results.map((r) => r.descendantId);
  }

  /**
   * Given a pageId and a set of candidate userIds, return the subset who can
   * access the page under its nearest explicit rule.
   * Space membership is enforced by the caller before this page-level filter.
   */
  async getUserIdsWithPageAccess(
    pageId: string,
    userIds: string[],
  ): Promise<string[]> {
    const rule = await this.findEffectivePageAccess(pageId);
    if (!rule || rule.accessLevel === 'open') return userIds;
    if (!userIds.length) return [];
    const rows = await this.db
      .selectFrom('pagePermissions')
      .leftJoin('groupUsers', 'groupUsers.groupId', 'pagePermissions.groupId')
      .select(['pagePermissions.userId', 'groupUsers.userId as groupUserId'])
      .where('pagePermissions.pageAccessId', '=', rule.pageAccessId)
      .execute();
    const allowed = new Set(
      rows.flatMap((row) => [row.userId, row.groupUserId]),
    );
    return userIds.filter((id) => allowed.has(id));
  }
}
