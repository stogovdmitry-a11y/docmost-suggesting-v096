import { ForbiddenException } from '@nestjs/common';
import { PageAccessService } from './page-access.service';
import { SpaceCaslAction } from '../../casl/interfaces/space-ability.type';

describe('PageAccessService: space and page permissions', () => {
  const page = { id: 'page', spaceId: 'space' } as any;
  const user = { id: 'user' } as any;
  const permissionRepo = { canUserEditPage: jest.fn() };
  const spaceAbility = { createForUser: jest.fn() };
  const service = new PageAccessService(
    permissionRepo as any,
    spaceAbility as any,
    {} as any,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    permissionRepo.canUserEditPage.mockResolvedValue({
      hasAnyRestriction: true,
      canAccess: true,
      canEdit: true,
    });
  });

  it('does not let a space reader edit despite page writer access', async () => {
    spaceAbility.createForUser.mockResolvedValue({
      can: (action: string) => action === SpaceCaslAction.Read,
      cannot: (action: string) => action !== SpaceCaslAction.Read,
    });
    await expect(
      service.validateCanViewWithPermissions(page, user),
    ).resolves.toEqual({
      canEdit: false,
      hasRestriction: true,
    });
    await expect(service.validateCanEdit(page, user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows editing only when both space and page allow it', async () => {
    spaceAbility.createForUser.mockResolvedValue({
      can: () => true,
      cannot: () => false,
    });
    await expect(
      service.validateCanViewWithPermissions(page, user),
    ).resolves.toEqual({
      canEdit: true,
      hasRestriction: true,
    });
    await expect(service.validateCanEdit(page, user)).resolves.toEqual({
      hasRestriction: true,
    });
    permissionRepo.canUserEditPage.mockResolvedValue({
      hasAnyRestriction: true,
      canAccess: true,
      canEdit: false,
    });
    await expect(service.validateCanEdit(page, user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('denies access when a restricted ancestor cannot be viewed', async () => {
    spaceAbility.createForUser.mockResolvedValue({
      can: () => true,
      cannot: () => false,
    });
    permissionRepo.canUserEditPage.mockResolvedValue({
      hasAnyRestriction: true,
      canAccess: false,
      canEdit: false,
    });
    await expect(
      service.validateCanViewWithPermissions(page, user),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.validateCanEdit(page, user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('keeps an unrestricted page editable for a space writer', async () => {
    spaceAbility.createForUser.mockResolvedValue({
      can: () => true,
      cannot: () => false,
    });
    permissionRepo.canUserEditPage.mockResolvedValue({
      hasAnyRestriction: false,
      canAccess: true,
      canEdit: true,
    });
    await expect(
      service.validateCanViewWithPermissions(page, user),
    ).resolves.toEqual({
      canEdit: true,
      hasRestriction: false,
    });
    await expect(service.validateCanEdit(page, user)).resolves.toEqual({
      hasRestriction: false,
    });
  });
});
