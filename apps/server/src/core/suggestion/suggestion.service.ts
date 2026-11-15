import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { CollaborationGateway } from '../../collaboration/collaboration.gateway';
import { CreateSuggestionDto } from './suggestion.dto';

export interface PageSuggestion {
  id: string;
  pageId: string;
  workspaceId: string;
  authorId: string;
  reviewerId: string | null;
  selection: { anchor: any; head: any };
  originalText: string;
  replacementText: string;
  status: 'pending' | 'applying' | 'accepted' | 'rejected';
  createdAt: Date;
  reviewedAt: Date | null;
}

@Injectable()
export class SuggestionService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly collaborationGateway: CollaborationGateway,
  ) {}

  async create(
    dto: CreateSuggestionDto,
    workspaceId: string,
    authorId: string,
  ) {
    const result = await sql<PageSuggestion>`
      INSERT INTO page_suggestions (page_id, workspace_id, author_id, selection, original_text, replacement_text)
      VALUES (${dto.pageId}::uuid, ${workspaceId}::uuid, ${authorId}::uuid,
        ${dto.selection}::jsonb, ${dto.originalText}, ${dto.replacementText})
      RETURNING id, page_id AS "pageId", workspace_id AS "workspaceId",
        author_id AS "authorId", reviewer_id AS "reviewerId",
        CASE WHEN jsonb_typeof(selection) = 'string'
          THEN (selection #>> '{}')::jsonb ELSE selection END AS selection,
        original_text AS "originalText", replacement_text AS "replacementText",
        status, created_at AS "createdAt", reviewed_at AS "reviewedAt"
    `.execute(this.db);
    return result.rows[0];
  }

  async list(pageId: string) {
    const result = await sql<PageSuggestion>`
      SELECT id, page_id AS "pageId", workspace_id AS "workspaceId",
        author_id AS "authorId", reviewer_id AS "reviewerId",
        CASE WHEN jsonb_typeof(selection) = 'string'
          THEN (selection #>> '{}')::jsonb ELSE selection END AS selection,
        original_text AS "originalText", replacement_text AS "replacementText",
        status, created_at AS "createdAt", reviewed_at AS "reviewedAt"
      FROM page_suggestions WHERE page_id = ${pageId}::uuid
      ORDER BY created_at DESC LIMIT 200
    `.execute(this.db);
    return result.rows;
  }

  async get(id: string): Promise<PageSuggestion> {
    const result = await sql<PageSuggestion>`
      SELECT id, page_id AS "pageId", workspace_id AS "workspaceId",
        author_id AS "authorId", reviewer_id AS "reviewerId",
        CASE WHEN jsonb_typeof(selection) = 'string'
          THEN (selection #>> '{}')::jsonb ELSE selection END AS selection,
        original_text AS "originalText", replacement_text AS "replacementText",
        status, created_at AS "createdAt", reviewed_at AS "reviewedAt"
      FROM page_suggestions WHERE id = ${id}::uuid
    `.execute(this.db);
    if (!result.rows[0]) throw new NotFoundException('Suggestion not found');
    return result.rows[0];
  }

  async review(
    suggestion: PageSuggestion,
    decision: 'accepted' | 'rejected',
    reviewer: User,
  ) {
    const claimed = await sql`
      UPDATE page_suggestions SET status = 'applying', reviewer_id = ${reviewer.id}::uuid
      WHERE id = ${suggestion.id}::uuid AND status = 'pending' RETURNING id
    `.execute(this.db);
    if (!claimed.rows.length)
      throw new ConflictException('Suggestion already reviewed');

    if (decision === 'accepted') {
      try {
        const applied = await this.collaborationGateway.handleYjsEvent(
          'acceptSuggestion',
          `page.${suggestion.pageId}`,
          {
            selection: suggestion.selection,
            originalText: suggestion.originalText,
            replacementText: suggestion.replacementText,
            user: reviewer,
          },
        );
        if (!applied)
          throw new ConflictException('Selected text changed; review manually');
      } catch (error) {
        await sql`UPDATE page_suggestions SET status = 'pending', reviewer_id = NULL
          WHERE id = ${suggestion.id}::uuid AND status = 'applying'`.execute(
          this.db,
        );
        throw error;
      }
    }
    await sql`UPDATE page_suggestions SET status = ${decision}, reviewed_at = now()
      WHERE id = ${suggestion.id}::uuid AND status = 'applying'`.execute(
      this.db,
    );
    return this.get(suggestion.id);
  }
}
