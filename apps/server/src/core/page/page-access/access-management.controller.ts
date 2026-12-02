import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { AuthUser } from '../../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../../common/decorators/auth-workspace.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { OAuthScope } from '../../../common/decorators/oauth-scope.decorator';
import {
  AccessLevelDto,
  AccessMemberDto,
  AccessPageDto,
} from './access-management.dto';
import { AccessManagementService } from './access-management.service';

@UseGuards(JwtAuthGuard)
@Controller('page-access')
export class AccessManagementController {
  constructor(private readonly service: AccessManagementService) {}

  @Post('info')
  @HttpCode(HttpStatus.OK)
  @OAuthScope('read')
  info(
    @Body() dto: AccessPageDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.service.info(dto.pageId, workspace.id, user, dto.cursor);
  }

  @Post('level')
  @HttpCode(HttpStatus.OK)
  @OAuthScope('write')
  async level(
    @Body() dto: AccessLevelDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.service.setLevel(dto.pageId, workspace.id, user, dto.level);
    return { ok: true };
  }

  @Post('member')
  @HttpCode(HttpStatus.OK)
  @OAuthScope('write')
  async member(
    @Body() dto: AccessMemberDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.service.setMember(dto, workspace.id, user);
    return { ok: true };
  }
}
