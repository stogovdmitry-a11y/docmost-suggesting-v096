import { CollaborationGateway } from './collaboration.gateway';
import { CollaborationHandler } from './collaboration.handler';

describe('closing collaboration sessions', () => {
  it('closes the named local document', async () => {
    const close = jest.fn();
    const socketClose = jest.fn();
    const gateway = Object.create(CollaborationGateway.prototype);
    gateway.hocuspocus = {
      documents: new Map([
        [
          'page.123',
          {
            connections: new Map([
              [{ close, webSocket: { close: socketClose } }, {}],
            ]),
          },
        ],
      ]),
    };
    gateway.redisSync = null;
    await gateway.closePageConnections('123');
    expect(close).toHaveBeenCalled();
    expect(socketClose).toHaveBeenCalledWith(1000, 'Page permissions changed');
  });

  it('routes a remote document close to its owner without opening it', async () => {
    const handleEvent = jest.fn().mockResolvedValue(undefined);
    const gateway = Object.create(CollaborationGateway.prototype);
    gateway.redisSync = { handleEvent };
    await gateway.closePageConnections('123');
    expect(handleEvent).toHaveBeenCalledWith(
      'closePageConnections',
      'page.123',
      {},
      true,
    );
    const socketClose = jest.fn();
    const hocuspocus = {
      documents: new Map([
        [
          'page.123',
          {
            connections: new Map([
              [{ close: jest.fn(), webSocket: { close: socketClose } }, {}],
            ]),
          },
        ],
      ]),
    };
    const handlers = new CollaborationHandler().getHandlers(hocuspocus as any);
    await handlers.closePageConnections('page.123', {});
    expect(socketClose).toHaveBeenCalledWith(1000, 'Page permissions changed');
  });
});
