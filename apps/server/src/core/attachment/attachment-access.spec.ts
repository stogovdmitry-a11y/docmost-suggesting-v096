import { NotFoundException } from '@nestjs/common';
import { AttachmentController } from './attachment.controller';

describe('public attachment after page restriction', () => {
  it('rejects a token issued before the page became restricted', async () => {
    const fileId = 'c0f017f3-9081-446b-849c-bd85adce7d19';
    const controller = Object.create(AttachmentController.prototype);
    controller.tokenService = {
      verifyJwt: jest.fn().mockResolvedValue({
        attachmentId: fileId,
        pageId: 'page',
        workspaceId: 'workspace',
      }),
    };
    controller.attachmentRepo = {
      findById: jest.fn().mockResolvedValue({
        pageId: 'page',
        spaceId: 'space',
        workspaceId: 'workspace',
      }),
    };
    controller.pagePermissions = {
      hasRestrictedAncestor: jest.fn().mockResolvedValue(true),
    };
    controller.shares = { allowsRestrictedPublicAttachment: jest.fn().mockResolvedValue(false) };
    controller.sendFileResponse = jest.fn();
    await expect(
      controller.getPublicFile(
        {} as any,
        {} as any,
        { id: 'workspace' } as any,
        fileId,
        'file.txt',
        'token',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(controller.sendFileResponse).not.toHaveBeenCalled();
  });
});
