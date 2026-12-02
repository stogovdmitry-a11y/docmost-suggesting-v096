import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';

export class AccessPageDto {
  @IsUUID() pageId: string;
  @IsOptional() @IsString() cursor?: string;
}

export class AccessLevelDto extends AccessPageDto {
  @IsIn(['open', 'restricted']) level: 'open' | 'restricted';
}

export class AccessMemberDto extends AccessPageDto {
  @IsIn(['user', 'group']) type: 'user' | 'group';
  @IsUUID() memberId: string;
  @IsIn(['reader', 'writer', 'remove']) role: 'reader' | 'writer' | 'remove';
}
