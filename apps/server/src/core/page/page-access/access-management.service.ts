import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { Page, User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PagePermissionRepo } from '@docmost/db/repos/page/page-permission.repo';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import { findHighestUserSpaceRole } from '@docmost/db/repos/space/utils';
import { SpaceRole } from '../../../common/helpers/types/permission';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';
import { executeTx } from '@docmost/db/utils';
import SpaceAbilityFactory from '../../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../../casl/interfaces/space-ability.type';
import { PageAccessService } from './page-access.service';
import { AccessMemberDto } from './access-management.dto';
import { CollaborationGateway } from '../../../collaboration/collaboration.gateway';

/** Custom core implementation of per-page access management. */
@Injectable()
export class AccessManagementService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pages: PageRepo,
    private readonly permissions: PagePermissionRepo,
    private readonly access: PageAccessService,
    private readonly abilities: SpaceAbilityFactory,
    private readonly collaboration: CollaborationGateway,
    private readonly spaceMembers: SpaceMemberRepo,
  ) {}

  private async hasEffectiveWriter(
    page: Page,
    accessId: string,
    trx: KyselyTransaction,
  ): Promise<boolean> {
    const direct = trx
      .selectFrom('pagePermissions')
      .select('userId')
      .where('pageAccessId', '=', accessId)
      .where('role', '=', 'writer')
      .where('userId', 'is not', null);
    const fromGroups = trx
      .selectFrom('pagePermissions')
      .innerJoin('groupUsers', 'groupUsers.groupId', 'pagePermissions.groupId')
      .select('groupUsers.userId as userId')
      .where('pagePermissions.pageAccessId', '=', accessId)
      .where('pagePermissions.role', '=', 'writer');
    const candidates = await trx
      .selectFrom('users')
      .select('id')
      .where('id', 'in', direct.unionAll(fromGroups))
      .where('workspaceId', '=', page.workspaceId)
      .where('deletedAt', 'is', null)
      .where('deactivatedAt', 'is', null)
      .execute();
    for (const candidate of candidates) {
      const role = findHighestUserSpaceRole(
        await this.spaceMembers.getUserSpaceRoles(
          candidate.id,
          page.spaceId,
          trx,
        ),
      );
      if (role !== SpaceRole.ADMIN && role !== SpaceRole.WRITER) continue;
      if (
        (await this.permissions.canUserEditPage(candidate.id, page.id, trx))
          .canEdit
      )
        return true;
    }
    return false;
  }

  private async reconnectSubtree(pageId: string): Promise<void> {
    const subtree = await this.pages.getPageAndDescendants(pageId, {
      includeContent: false,
    });
    for (const descendant of subtree) {
      await this.collaboration.closePageConnections(descendant.id);
    }
  }

  private async getPage(pageId: string, workspaceId: string): Promise<Page> {
    const page = await this.pages.findById(pageId);
    if (!page || page.workspaceId !== workspaceId || page.deletedAt) {
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  private async requireManager(
    page: Page,
    user: User,
    trx?: KyselyTransaction,
  ): Promise<void> {
    await this.access.validateCanView(page, user, trx);
    const ability = await this.abilities.createForUser(user, page.spaceId, trx);
    if (ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Settings)) return;
    await this.access.validateCanEdit(page, user, trx);
  }

  async info(pageId: string, workspaceId: string, user: User, cursor?: string) {
    const page = await this.getPage(pageId, workspaceId);
    await this.access.validateCanView(page, user);
    const direct = await this.permissions.findPageAccessByPageId(page.id);
    const ancestor = await this.permissions.findEffectivePageAccess(
      page.id,
      true,
    );
    const ability = await this.abilities.createForUser(user, page.spaceId);
    const effective = await this.access.validateCanViewWithPermissions(
      page,
      user,
    );
    const canManage =
      ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Settings) ||
      effective.canEdit;
    const pagination = new PaginationOptions();
    pagination.limit = 100;
    pagination.cursor = cursor;
    const members =
      direct && canManage
        ? await this.permissions.getPagePermissionsPaginated(
            direct.id,
            pagination,
          )
        : { items: [], meta: null };
    return {
      level: direct?.accessLevel ?? 'inherit',
      restricted: direct?.accessLevel === 'restricted',
      ancestor: !direct ? (ancestor ?? null) : null,
      canManage,
      members,
    };
  }

  async setLevel(
    pageId: string,
    workspaceId: string,
    user: User,
    level: 'inherit' | 'open' | 'restricted',
  ) {
    const page = await this.getPage(pageId, workspaceId);
    await this.requireManager(page, user);
    await executeTx(this.db, async (trx) => {
      // Serialize hierarchy changes, including parent/child edits, within the workspace.
      await trx
        .selectFrom('workspaces')
        .select('id')
        .where('id', '=', workspaceId)
        .forUpdate()
        .executeTakeFirstOrThrow();
      // Serialize changes even before page_access exists.
      await trx
        .selectFrom('pages')
        .select('id')
        .where('id', '=', page.id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      await this.requireManager(page, user, trx);
      const current = await this.permissions.findPageAccessByPageId(
        page.id,
        trx,
      );
      if (level === 'inherit' && current) {
        await this.permissions.deletePageAccess(page.id, trx);
      } else if (level !== 'inherit' && current?.accessLevel !== level) {
        if (current) await this.permissions.deletePageAccess(page.id, trx);
        const created = await this.permissions.insertPageAccess(
          {
            pageId: page.id,
            workspaceId,
            spaceId: page.spaceId,
            accessLevel: level,
            creatorId: user.id,
          },
          trx,
        );
        if (level === 'restricted')
          await this.permissions.insertPagePermissions(
            [
              {
                pageAccessId: created.id,
                userId: user.id,
                role: 'writer',
                addedById: user.id,
              },
            ],
            trx,
          );
      }
    });
    await this.reconnectSubtree(page.id);
  }

  async setMember(dto: AccessMemberDto, workspaceId: string, user: User) {
    const page = await this.getPage(dto.pageId, workspaceId);
    await this.requireManager(page, user);
    await executeTx(this.db, async (trx) => {
      await trx
        .selectFrom('workspaces')
        .select('id')
        .where('id', '=', workspaceId)
        .forUpdate()
        .executeTakeFirstOrThrow();
      await trx
        .selectFrom('pages')
        .select('id')
        .where('id', '=', page.id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      await this.requireManager(page, user, trx);
      const current = await this.permissions.findPageAccessByPageId(
        page.id,
        trx,
      );
      if (current?.accessLevel !== 'restricted')
        throw new BadRequestException('Page is not restricted');
      const member =
        dto.type === 'user'
          ? await trx
              .selectFrom('users')
              .select('id')
              .where('id', '=', dto.memberId)
              .where('workspaceId', '=', workspaceId)
              .where('deletedAt', 'is', null)
              .executeTakeFirst()
          : await trx
              .selectFrom('groups')
              .select('id')
              .where('id', '=', dto.memberId)
              .where('workspaceId', '=', workspaceId)
              .where('deletedAt', 'is', null)
              .executeTakeFirst();
      if (!member) throw new BadRequestException('Member not found');
      const existing =
        dto.type === 'user'
          ? await this.permissions.findPagePermissionByUserId(
              current.id,
              dto.memberId,
              trx,
            )
          : await this.permissions.findPagePermissionByGroupId(
              current.id,
              dto.memberId,
              trx,
            );
      if (
        existing?.role === 'writer' &&
        dto.role !== 'writer' &&
        (await this.permissions.countWritersByPageAccessId(current.id, {
          trx,
        })) <= 1
      ) {
        throw new ForbiddenException('The last writer cannot be removed');
      }
      const target =
        dto.type === 'user'
          ? { userId: dto.memberId }
          : { groupId: dto.memberId };
      if (dto.role === 'remove') {
        if (dto.type === 'user')
          await this.permissions.deletePagePermissionByUserId(
            current.id,
            dto.memberId,
            trx,
          );
        else
          await this.permissions.deletePagePermissionByGroupId(
            current.id,
            dto.memberId,
            trx,
          );
      } else if (existing) {
        await this.permissions.updatePagePermissionRole(
          current.id,
          dto.role,
          target,
          trx,
        );
      } else {
        await this.permissions.insertPagePermissions(
          [
            {
              pageAccessId: current.id,
              ...target,
              role: dto.role,
              addedById: user.id,
            },
          ],
          trx,
        );
      }
      if (
        existing?.role === 'writer' &&
        dto.role !== 'writer' &&
        !(await this.hasEffectiveWriter(page, current.id, trx))
      ) {
        throw new ForbiddenException(
          'At least one member with effective edit access must remain',
        );
      }
    });
    await this.reconnectSubtree(page.id);
  }
}
