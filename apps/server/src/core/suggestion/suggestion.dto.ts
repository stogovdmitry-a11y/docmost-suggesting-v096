import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateSuggestionDto {
  @IsUUID() pageId: string;
  @IsObject() selection: { anchor: any; head: any };
  @IsString() @IsNotEmpty() @MaxLength(2000) originalText: string;
  @IsString() @MaxLength(2000) replacementText: string;
}

export class ListSuggestionsDto {
  @IsUUID() pageId: string;
}

export class ReviewSuggestionDto {
  @IsUUID() suggestionId: string;
  @IsIn(['accepted', 'rejected']) decision: 'accepted' | 'rejected';
}
