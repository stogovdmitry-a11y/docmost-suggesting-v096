import { ForbiddenException } from '@nestjs/common';
import { SuggestionController } from './suggestion.controller';

describe('SuggestionController permissions', () => {
  const page = {
    id: 'page-id',
    workspaceId: 'workspace-id',
    creatorId: 'owner-id',
    deletedAt: null,
  };
  const suggestion = {
    id: 'suggestion-id',
    pageId: page.id,
    workspaceId: page.workspaceId,
  };
  const service = {
    create: jest.fn(),
    list: jest.fn(),
    get: jest.fn(),
    review: jest.fn(),
  };
  const pages = { findById: jest.fn() };
  const access = { validateCanView: jest.fn(), validateCanEdit: jest.fn() };
  const controller = new SuggestionController(
    service as any,
    pages as any,
    access as any,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    pages.findById.mockResolvedValue(page);
    service.get.mockResolvedValue(suggestion);
  });

  it('lets a reader submit without granting page edit access', async () => {
    const position = {
      type: { client: 1, clock: 1 },
      tname: null,
      item: null,
      assoc: 0,
    };
    const dto = {
      pageId: page.id,
      selection: { anchor: position, head: position },
      originalText: 'old',
      replacementText: 'new',
    };
    await controller.create(
      dto,
      { id: 'reader-id' } as any,
      { id: page.workspaceId } as any,
    );
    expect(access.validateCanView).toHaveBeenCalled();
    expect(access.validateCanEdit).not.toHaveBeenCalled();
    expect(service.create).toHaveBeenCalledWith(
      dto,
      page.workspaceId,
      'reader-id',
    );
  });

  it('refuses review by an editor who is not the creator', async () => {
    await expect(
      controller.review(
        { suggestionId: suggestion.id, decision: 'accepted' },
        { id: 'other-editor' } as any,
        { id: page.workspaceId } as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.review).not.toHaveBeenCalled();
  });
});
