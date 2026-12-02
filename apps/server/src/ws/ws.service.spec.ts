import { WsService } from './ws.service';
import { SpaceRole } from '../common/helpers/types/permission';

describe('WsService restriction changes', () => {
  it('does not broadcast a newly restricted page to the whole space', async () => {
    const repo = {
      hasRestrictedPagesInSpace: jest
        .fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true),
      hasRestrictedAncestor: jest.fn().mockResolvedValue(true),
    };
    const roles = {
      getUserSpaceRoles: jest
        .fn()
        .mockResolvedValue([{ role: SpaceRole.WRITER }]),
    };
    const service = new WsService(repo as any, {} as any, roles as any);
    service.setServer({ in: () => ({ fetchSockets: async () => [] }) } as any);
    const emit = jest.fn();
    const client = {
      id: 'socket',
      data: { userId: 'user' },
      rooms: new Set(['space-space']),
      broadcast: { to: () => ({ emit }) },
    };
    const event = {
      operation: 'deleteTreeNode',
      spaceId: 'space',
      payload: { node: { id: 'page' } },
    };

    await service.handleTreeEvent(client as any, event);
    await service.handleTreeEvent(client as any, event);

    expect(emit).toHaveBeenCalledTimes(1);
    expect(repo.hasRestrictedPagesInSpace).toHaveBeenCalledTimes(2);
    expect(repo.hasRestrictedAncestor).toHaveBeenCalledWith('page');
  });
});
