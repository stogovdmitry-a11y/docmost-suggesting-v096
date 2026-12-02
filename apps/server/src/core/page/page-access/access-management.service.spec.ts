import { ForbiddenException } from '@nestjs/common';
import { AccessManagementService } from './access-management.service';

describe('AccessManagementService', () => {
  const user = { id: 'manager' } as any;
  const page = {
    id: 'page',
    workspaceId: 'workspace',
    spaceId: 'space',
  } as any;
  let permissions: any;
  let service: AccessManagementService;
  let closePageConnections: jest.Mock;

  beforeEach(() => {
    const query: any = {
      select: () => query,
      where: () => query,
      forUpdate: () => query,
      executeTakeFirstOrThrow: async () => ({ id: 'page' }),
      executeTakeFirst: async () => ({ id: 'member' }),
    };
    const trx = { selectFrom: () => query };
    const db = { transaction: () => ({ execute: (fn: any) => fn(trx) }) };
    permissions = {
      findPageAccessByPageId: jest.fn(),
      insertPageAccess: jest.fn(),
      insertPagePermissions: jest.fn(),
      findPagePermissionByUserId: jest.fn(),
      countWritersByPageAccessId: jest.fn(),
      deletePagePermissionByUserId: jest.fn(),
    };
    closePageConnections = jest.fn().mockResolvedValue(undefined);
    service = new AccessManagementService(
      db as any,
      {
        findById: jest.fn().mockResolvedValue(page),
        getPageAndDescendants: jest
          .fn()
          .mockResolvedValue([{ id: 'page' }, { id: 'child' }]),
      } as any,
      permissions,
      { validateCanView: jest.fn(), validateCanEdit: jest.fn() } as any,
      {
        createForUser: jest.fn().mockResolvedValue({ can: () => true }),
      } as any,
      { closePageConnections } as any,
      {} as any,
    );
  });

  it('creates a restriction and grants the creator writer access', async () => {
    permissions.findPageAccessByPageId.mockResolvedValue(undefined);
    permissions.insertPageAccess.mockResolvedValue({ id: 'access', accessLevel: 'restricted' });
    await service.setLevel(page.id, page.workspaceId, user, 'restricted');
    expect(permissions.insertPagePermissions).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          pageAccessId: 'access',
          userId: 'manager',
          role: 'writer',
        }),
      ],
      expect.anything(),
    );
    expect(closePageConnections.mock.calls).toEqual([['page'], ['child']]);
  });

  it('refuses to remove the last writer', async () => {
    permissions.findPageAccessByPageId.mockResolvedValue({ id: 'access', accessLevel: 'restricted' });
    permissions.findPagePermissionByUserId.mockResolvedValue({
      role: 'writer',
    });
    permissions.countWritersByPageAccessId.mockResolvedValue(1);
    await expect(
      service.setMember(
        { pageId: page.id, type: 'user', memberId: 'member', role: 'remove' },
        page.workspaceId,
        user,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(permissions.deletePagePermissionByUserId).not.toHaveBeenCalled();
  });
});
