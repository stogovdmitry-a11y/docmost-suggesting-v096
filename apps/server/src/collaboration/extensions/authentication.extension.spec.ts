import { AuthenticationExtension } from './authentication.extension';
import { SpaceRole } from '../../common/helpers/types/permission';

describe('collaboration page permissions', () => {
  it('keeps a space reader read-only even with page writer access', async () => {
    const extension = new AuthenticationExtension(
      {
        verifyJwt: jest
          .fn()
          .mockResolvedValue({ sub: 'user', workspaceId: 'workspace' }),
      } as any,
      { findById: jest.fn().mockResolvedValue({ id: 'user' }) } as any,
      {
        findById: jest.fn().mockResolvedValue({ id: 'page', spaceId: 'space' }),
      } as any,
      {
        getUserSpaceRoles: jest
          .fn()
          .mockResolvedValue([{ role: SpaceRole.READER }]),
      } as any,
      {
        canUserEditPage: jest.fn().mockResolvedValue({
          hasAnyRestriction: true,
          canAccess: true,
          canEdit: true,
        }),
      } as any,
    );
    const data = {
      documentName: 'page.page',
      token: 'token',
      connectionConfig: {},
    } as any;
    await extension.onAuthenticate(data);
    expect(data.connectionConfig.readOnly).toBe(true);
  });

  it('closes a live connection when the user loses page access', async () => {
    const extension = new AuthenticationExtension(
      {} as any,
      {
        findById: jest
          .fn()
          .mockResolvedValue({ id: 'user', workspaceId: 'workspace' }),
      } as any,
      {
        findById: jest
          .fn()
          .mockResolvedValue({
            id: 'page',
            spaceId: 'space',
            workspaceId: 'workspace',
          }),
      } as any,
      {
        getUserSpaceRoles: jest
          .fn()
          .mockResolvedValue([{ role: SpaceRole.WRITER }]),
      } as any,
      {
        canUserEditPage: jest
          .fn()
          .mockResolvedValue({
            hasAnyRestriction: true,
            canAccess: false,
            canEdit: false,
          }),
      } as any,
    );
    const close = jest.fn();
    await expect(
      extension.beforeHandleMessage({
        documentName: 'page.page',
        context: { user: { id: 'user', workspaceId: 'workspace' } },
        connection: { close },
      } as any),
    ).rejects.toThrow();
    expect(close).toHaveBeenCalled();
  });
});
