import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { CollaborationGateway } from './collaboration.gateway';

/** Close live documents after membership changes; clients must authenticate again. */
@Injectable()
export class AccessRevocationService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly collaboration: CollaborationGateway,
  ) {}

  async closeWorkspace(workspaceId: string): Promise<void> {
    const pages = await this.db
      .selectFrom('pages')
      .select('id')
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .execute();
    await this.closePages(pages);
  }

  async closeSpace(spaceId: string): Promise<void> {
    const pages = await this.db
      .selectFrom('pages')
      .select('id')
      .where('spaceId', '=', spaceId)
      .where('deletedAt', 'is', null)
      .execute();
    await this.closePages(pages);
  }

  private async closePages(pages: { id: string }[]): Promise<void> {
    for (let offset = 0; offset < pages.length; offset += 25) {
      await Promise.all(
        pages
          .slice(offset, offset + 25)
          .map((page) => this.collaboration.closePageConnections(page.id)),
      );
    }
  }
}
