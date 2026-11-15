import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OAuthScope } from '../../common/decorators/oauth-scope.decorator';
import { PageAccessService } from '../page/page-access/page-access.service';
import {
  CreateSuggestionDto,
  ListSuggestionsDto,
  ReviewSuggestionDto,
} from './suggestion.dto';
import { SuggestionService } from './suggestion.service';
import { yjsSelectionSchema } from '../comment/dto/create-comment.dto';

@UseGuards(JwtAuthGuard)
@Controller('suggestions')
export class SuggestionController {
  constructor(
    private readonly service: SuggestionService,
    private readonly pages: PageRepo,
    private readonly access: PageAccessService,
  ) {}

  @Post('create')
  @OAuthScope('write')
  async create(
    @Body() dto: CreateSuggestionDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const page = await this.pages.findById(dto.pageId);
    if (!page || page.workspaceId !== workspace.id || page.deletedAt)
      throw new NotFoundException('Page not found');
    await this.access.validateCanView(page, user);
    if (
      !yjsSelectionSchema.safeParse(dto.selection).success ||
      dto.originalText === dto.replacementText
    )
      throw new BadRequestException('Invalid suggestion');
    return this.service.create(dto, workspace.id, user.id);
  }

  @Post('list')
  @OAuthScope('read')
  async list(
    @Body() dto: ListSuggestionsDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const page = await this.pages.findById(dto.pageId);
    if (!page || page.workspaceId !== workspace.id || page.deletedAt)
      throw new NotFoundException('Page not found');
    await this.access.validateCanView(page, user);
    return this.service.list(page.id);
  }

  @Post('review')
  @OAuthScope('write')
  async review(
    @Body() dto: ReviewSuggestionDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const suggestion = await this.service.get(dto.suggestionId);
    const page = await this.pages.findById(suggestion.pageId);
    if (
      !page ||
      page.workspaceId !== workspace.id ||
      page.deletedAt ||
      suggestion.workspaceId !== workspace.id
    )
      throw new NotFoundException('Suggestion not found');
    await this.access.validateCanEdit(page, user);
    if (page.creatorId !== user.id)
      throw new ForbiddenException(
        'Only the page owner can review suggestions',
      );
    return this.service.review(suggestion, dto.decision, user);
  }
}
